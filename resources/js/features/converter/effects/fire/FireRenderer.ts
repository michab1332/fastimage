import type { Rect } from '../types';
import fragmentSource from './fire.frag.glsl?raw';

/** One triangle large enough to cover the whole canvas. */
const vertexSource = `#version 300 es
void main() {
    vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export type FireFrame = {
    width: number;
    height: number;
    rect: Rect;
    time: number;
    burn: number;
    reveal: number;
    campfire: number;
};

const maxPixelRatio = 2;

/** Runs the fire shader on a canvas of its own. */
export class FireRenderer {
    readonly canvas = document.createElement('canvas');

    private readonly gl: WebGL2RenderingContext;
    private readonly program: WebGLProgram;
    private readonly seed = Math.random() * 100;

    constructor() {
        const gl = this.canvas.getContext('webgl2', { antialias: false });

        if (!gl) {
            throw new Error('WebGL 2 is not available');
        }

        this.gl = gl;
        this.program = this.createProgram();
        gl.useProgram(this.program);
        gl.uniform1i(this.uniform('uPhoto'), 0);
        gl.uniform1i(this.uniform('uResult'), 1);
        gl.uniform1f(this.uniform('uSeed'), this.seed);
    }

    setPhoto(photo: ImageBitmap, rect: Rect) {
        this.setTexture(0, photo, rect);
    }

    setResult(result: ImageBitmap, rect: Rect) {
        this.setTexture(1, result, rect);
    }

    render({ width, height, rect, time, burn, reveal, campfire }: FireFrame) {
        const { gl, canvas } = this;
        const ratio = pixelRatio();

        // Setting the size clears the canvas, even when it stays the same.
        if (
            canvas.width !== Math.round(width * ratio) ||
            canvas.height !== Math.round(height * ratio)
        ) {
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            gl.viewport(0, 0, canvas.width, canvas.height);
        }

        gl.uniform2f(this.uniform('uStage'), width, height);
        gl.uniform4f(
            this.uniform('uRect'),
            rect.x,
            rect.y,
            rect.width,
            rect.height,
        );
        gl.uniform1f(this.uniform('uPixelRatio'), ratio);
        gl.uniform1f(this.uniform('uTime'), time);
        gl.uniform1f(this.uniform('uBurn'), burn);
        gl.uniform1f(this.uniform('uReveal'), reveal);
        gl.uniform1f(this.uniform('uCampfire'), campfire);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /** Browsers allow only a few live WebGL contexts, so give this one back now. */
    dispose() {
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    private uniform(name: string) {
        return this.gl.getUniformLocation(this.program, name);
    }

    private setTexture(unit: number, photo: ImageBitmap, rect: Rect) {
        const { gl } = this;

        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            scaleToFit(photo, rect),
        );
    }

    private createProgram(): WebGLProgram {
        const { gl } = this;
        const program = gl.createProgram();

        for (const [type, source] of [
            [gl.VERTEX_SHADER, vertexSource],
            [gl.FRAGMENT_SHADER, fragmentSource],
        ] as const) {
            const shader = gl.createShader(type);

            if (!shader) {
                throw new Error('The WebGL context was lost');
            }

            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);

            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                throw new Error(gl.getShaderInfoLog(shader) ?? 'Bad shader');
            }
        }

        gl.linkProgram(program);

        return program;
    }
}

function pixelRatio(): number {
    return Math.min(window.devicePixelRatio, maxPixelRatio);
}

/** A tall screenshot can exceed the largest texture a phone accepts. */
function scaleToFit(photo: ImageBitmap, rect: Rect): HTMLCanvasElement {
    const canvas = document.createElement('canvas');

    canvas.width = Math.ceil(rect.width * pixelRatio());
    canvas.height = Math.ceil(rect.height * pixelRatio());

    const context = canvas.getContext('2d');

    if (context) {
        context.imageSmoothingQuality = 'high';
        context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    }

    return canvas;
}
