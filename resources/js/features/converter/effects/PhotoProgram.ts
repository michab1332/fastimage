import type { Rect } from './types';

const maxPixelRatio = 2;

type Sources = { vertex: string; fragment: string };

/**
 * A WebGL canvas with one shader that knows the original (`uPhoto`) and the
 * converted photo (`uResult`). An effect draws it onto the stage as an image.
 */
export class PhotoProgram {
    readonly canvas = document.createElement('canvas');
    readonly gl: WebGL2RenderingContext;

    private readonly program: WebGLProgram;
    private floatsPerVertex = 0;

    constructor(sources: Sources, options?: WebGLContextAttributes) {
        const gl = this.canvas.getContext('webgl2', options);

        if (!gl) {
            throw new Error('WebGL 2 is not available');
        }

        this.gl = gl;
        this.program = createProgram(gl, sources);
        gl.useProgram(this.program);
        gl.uniform1i(gl.getUniformLocation(this.program, 'uPhoto'), 0);
        gl.uniform1i(gl.getUniformLocation(this.program, 'uResult'), 1);
    }

    setPhoto(photo: ImageBitmap, rect: Rect) {
        this.setTexture('uPhoto', 0, scaleToFit(photo, rect));
    }

    setResult(result: ImageBitmap, rect: Rect) {
        this.setTexture('uResult', 1, scaleToFit(result, rect));
    }

    /** Gives the shader one more image besides both photos. */
    setExtraTexture(name: string, image: HTMLCanvasElement) {
        this.setTexture(name, 2, image);
    }

    /** Clears the canvas and returns its pixel ratio. */
    prepare(width: number, height: number): number {
        const { gl, canvas } = this;
        const ratio = pixelRatio();
        const pixelWidth = Math.round(width * ratio);
        const pixelHeight = Math.round(height * ratio);

        if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
            canvas.width = pixelWidth;
            canvas.height = pixelHeight;
            gl.viewport(0, 0, pixelWidth, pixelHeight);
        }

        gl.clear(gl.COLOR_BUFFER_BIT);

        return ratio;
    }

    /** Sets a float, vec2, vec3 or vec4, depending on how many values it gets. */
    setUniform(name: string, ...values: number[]) {
        const { gl } = this;
        const location = gl.getUniformLocation(this.program, name);

        switch (values.length) {
            case 1:
                return gl.uniform1fv(location, values);
            case 2:
                return gl.uniform2fv(location, values);
            case 3:
                return gl.uniform3fv(location, values);
            default:
                return gl.uniform4fv(location, values);
        }
    }

    /** Tells how many numbers of each vertex go to which input of the shader. */
    layOutVertices(sizes: Record<string, number>) {
        const { gl } = this;
        const floats = Object.values(sizes).reduce((sum, size) => sum + size);
        let offset = 0;

        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());

        for (const [name, size] of Object.entries(sizes)) {
            const location = gl.getAttribLocation(this.program, name);

            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(
                location,
                size,
                gl.FLOAT,
                false,
                floats * Float32Array.BYTES_PER_ELEMENT,
                offset * Float32Array.BYTES_PER_ELEMENT,
            );
            offset += size;
        }

        this.floatsPerVertex = floats;
    }

    drawTriangles(vertices: number[]) {
        const { gl } = this;

        gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array(vertices),
            gl.DYNAMIC_DRAW,
        );
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / this.floatsPerVertex);
    }

    /** Browsers allow only a few live WebGL contexts, so give this one back now. */
    dispose() {
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }

    private setTexture(name: string, unit: number, image: HTMLCanvasElement) {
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
            image,
        );
        gl.uniform1i(gl.getUniformLocation(this.program, name), unit);
    }
}

function createProgram(
    gl: WebGL2RenderingContext,
    { vertex, fragment }: Sources,
): WebGLProgram {
    const program = gl.createProgram();

    for (const [type, source] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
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
