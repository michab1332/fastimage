import { drawBar } from '../bar';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Rect, Scene } from '../types';
import fragment from './glass.frag.glsl?raw';
import vertex from './glass.vert.glsl?raw';
import { shatter } from './shatter';
import type { Point } from './shatter';

type Vector = { x: number; y: number; z: number };

type Shard = {
    corners: Point[];
    center: Point;
    /** 0 at the impact, 1 at the farthest corner. */
    remoteness: number;
    /** Where it hangs in the air, relative to its place in the photo. */
    offset: Vector;
    axis: Vector;
    angle: number;
    sway: number;
};

type Splinter = {
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
    size: number;
    age: number;
    lifetime: number;
};

const crackDuration = 0.32;
const splinterCount = 46;
const floatsPerVertex = 9;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const easeOut = (t: number) => 1 - (1 - t) ** 5;
const easeInOut = (t: number) =>
    t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
const spread = (range: number) => (Math.random() * 2 - 1) * range;

/**
 * The photo is hit, cracks and bursts. Its shards hang in the air in slow
 * motion until the result is ready, then fly home and the glass heals.
 */
export class GlassEffect implements ConversionEffect {
    readonly durations = { destroy: 1.5, hold: 0.6, rebuild: 1.5 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: true },
    );
    private shards: Shard[] = [];
    private splinters: Splinter[] = [];
    /** Position within the photo, from 0 to 1. */
    private readonly impact: Point = {
        x: 0.5 + spread(0.18),
        y: 0.45 + spread(0.15),
    };
    /** Size of the photo when it broke; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private clock = 0;
    private hasBurst = false;
    private hasResult = false;

    constructor() {
        const { gl } = this.program;
        const stride = floatsPerVertex * Float32Array.BYTES_PER_ELEMENT;
        let offset = 0;

        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        for (const [name, size] of [
            ['aPosition', 3],
            ['aNormal', 3],
            ['aUv', 2],
            ['aEdge', 1],
        ] as const) {
            const location = this.program.attribute(name);

            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(
                location,
                size,
                gl.FLOAT,
                false,
                stride,
                offset,
            );
            offset += size * Float32Array.BYTES_PER_ELEMENT;
        }
    }

    start({ photo, rect }: Scene) {
        const { width, height } = rect;
        const impact = { x: this.impact.x * width, y: this.impact.y * height };

        this.program.setPhoto(photo, rect);
        this.size = { width, height };
        // Without a depth buffer the farthest shards have to be drawn first.
        this.shards = shatter(width, height, impact)
            .map((corners) => createShard(corners, impact, rect))
            .sort((a, b) => a.offset.z - b.offset.z);
    }

    update(scene: Scene, seconds: number) {
        this.clock += seconds;

        if (scene.result && !this.hasResult) {
            this.program.setResult(scene.result, scene.rect);
            this.hasResult = true;
        }

        if (!this.hasBurst && scene.elapsed >= crackDuration) {
            this.hasBurst = true;
            this.addSplinters(scene.rect);
        }

        for (const splinter of this.splinters) {
            splinter.age += seconds;
            splinter.velocityY += 700 * seconds;
            splinter.x += splinter.velocityX * seconds;
            splinter.y += splinter.velocityY * seconds;
        }

        this.splinters = this.splinters.filter(
            ({ age, lifetime }) => age < lifetime,
        );
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, progress } = scene;
        const { program, size, impact } = this;
        const { gl } = program;
        const cracking =
            phase === 'destroy' ? clamp(scene.elapsed / crackDuration) : 1;
        const healing =
            phase === 'rebuild' ? clamp((progress - 0.62) / 0.38) : 0;
        const vertices = this.buildVertices(scene);

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform(
            'uCenter',
            rect.x + rect.width / 2 + this.shake(scene),
            rect.y + rect.height / 2,
        );
        program.setUniform('uCamera', Math.max(rect.width, rect.height) * 2);
        program.setUniform('uSize', size.width, size.height);
        program.setUniform(
            'uImpact',
            impact.x * size.width,
            impact.y * size.height,
        );
        program.setUniform(
            'uCracked',
            Math.hypot(size.width, size.height) * 1.1 * cracking ** 0.6,
        );
        program.setUniform('uCrackStrength', 1 - healing);
        program.setUniform('uLoose', this.looseness(scene, 0.5));
        program.setUniform(
            'uMix',
            phase === 'rebuild' ? clamp(progress / 0.4) : 0,
        );
        program.setUniform('uGleam', -0.4 + healing * 2.3);
        gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / floatsPerVertex);
        context.drawImage(program.canvas, 0, 0, width, height);

        this.drawSplinters(context);
        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }

    private shake({ phase, elapsed }: Scene): number {
        return phase === 'destroy'
            ? Math.sin(elapsed * 95) * 7 * Math.exp(-elapsed * 11)
            : 0;
    }

    /** 0 for a shard in its place, 1 for one hanging in the air. */
    private looseness(
        { phase, elapsed, progress }: Scene,
        remoteness: number,
    ): number {
        switch (phase) {
            case 'destroy': {
                const delay = crackDuration + remoteness * 0.12;

                return easeOut(
                    clamp((elapsed - delay) / (this.durations.destroy - delay)),
                );
            }
            case 'hold':
                return 1;
            case 'rebuild':
                // Outer shards return first, and the hole in the middle closes last.
                return (
                    1 -
                    easeInOut(clamp((progress - (1 - remoteness) * 0.2) / 0.5))
                );
        }
    }

    private buildVertices(scene: Scene): Float32Array {
        const scale = scene.rect.width / this.size.width;
        const vertices: number[] = [];

        for (const shard of this.shards) {
            this.addShard(
                vertices,
                shard,
                this.looseness(scene, shard.remoteness),
                scale,
            );
        }

        return new Float32Array(vertices);
    }

    private addShard(
        vertices: number[],
        shard: Shard,
        looseness: number,
        scale: number,
    ) {
        const { corners, center, offset, axis, sway } = shard;
        const { width, height } = this.size;
        const drift = this.clock * 1.2 + sway;
        const angle = (shard.angle + Math.sin(drift) * 0.55) * looseness;
        const bob = Math.sin(drift * 1.3) * 7;
        const normal = rotate({ x: 0, y: 0, z: 1 }, axis, angle);

        const add = (point: Point, edge: number) => {
            const arm = { x: point.x - center.x, y: point.y - center.y, z: 0 };
            // Exact when in place, so that neighbours leave no gaps.
            const turned = looseness === 0 ? arm : rotate(arm, axis, angle);

            vertices.push(
                (center.x - width / 2 + turned.x + offset.x * looseness) *
                    scale,
                (center.y -
                    height / 2 +
                    turned.y +
                    (offset.y + bob) * looseness) *
                    scale,
                (turned.z + offset.z * looseness) * scale,
                normal.x,
                normal.y,
                normal.z,
                point.x / width,
                point.y / height,
                edge,
            );
        };

        for (const [index, corner] of corners.entries()) {
            const next = corners[(index + 1) % corners.length] ?? corner;

            add(center, distanceToLine(center, corner, next) * scale);
            add(corner, 0);
            add(next, 0);
        }
    }

    private addSplinters(rect: Rect) {
        for (let index = 0; index < splinterCount; index++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 60 + Math.random() * 320;

            this.splinters.push({
                x: rect.x + this.impact.x * rect.width,
                y: rect.y + this.impact.y * rect.height,
                velocityX: Math.cos(angle) * speed,
                velocityY: Math.sin(angle) * speed - 120,
                size: 2 + Math.random() * 5,
                age: 0,
                lifetime: 0.5 + Math.random() * 0.6,
            });
        }
    }

    private drawSplinters(context: CanvasRenderingContext2D) {
        context.save();
        context.fillStyle = '#ffffff';

        for (const { x, y, size, age, lifetime } of this.splinters) {
            const turn = age * 9 + size;

            context.globalAlpha = 1 - age / lifetime;
            context.beginPath();
            context.moveTo(
                x + Math.cos(turn) * size,
                y + Math.sin(turn) * size,
            );
            context.lineTo(
                x + Math.cos(turn + 2.3) * size,
                y + Math.sin(turn + 2.3) * size,
            );
            context.lineTo(
                x + Math.cos(turn + 3.3) * size * 0.6,
                y + Math.sin(turn + 3.3) * size * 0.6,
            );
            context.fill();
        }

        context.restore();
    }
}

function createShard(corners: Point[], impact: Point, rect: Rect): Shard {
    const center = {
        x: corners.reduce((sum, { x }) => sum + x, 0) / corners.length,
        y: corners.reduce((sum, { y }) => sum + y, 0) / corners.length,
    };
    const reach = Math.max(rect.width, rect.height);
    const away = { x: center.x - impact.x, y: center.y - impact.y };
    const distance = Math.hypot(away.x, away.y) || 1;
    const remoteness = clamp(distance / reach);
    // Shards near the impact are thrown the farthest.
    const push = (1 - remoteness) * 0.13 * reach;
    const tilt = Math.random() * Math.PI * 2;

    return {
        corners,
        center,
        remoteness,
        offset: {
            // The cloud shrinks a little, or its rim would leave the stage.
            x:
                (away.x / distance) * push +
                (rect.width / 2 - center.x) * 0.16 +
                spread(0.03 * reach),
            y:
                (away.y / distance) * push +
                (rect.height / 2 - center.y) * 0.16 +
                spread(0.03 * reach),
            z: (Math.random() * (1.1 - remoteness * 0.6) - 0.65) * 0.7 * reach,
        },
        axis: { x: Math.cos(tilt), y: Math.sin(tilt), z: 0 },
        angle: (0.25 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1),
        sway: Math.random() * Math.PI * 2,
    };
}

function distanceToLine(point: Point, from: Point, to: Point): number {
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;

    return (
        Math.abs(
            (to.x - from.x) * (point.y - from.y) -
                (to.y - from.y) * (point.x - from.x),
        ) / length
    );
}

/** Turns a vector around an axis (Rodrigues' formula). */
function rotate(vector: Vector, axis: Vector, angle: number): Vector {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const along =
        (axis.x * vector.x + axis.y * vector.y + axis.z * vector.z) * (1 - cos);

    return {
        x:
            vector.x * cos +
            (axis.y * vector.z - axis.z * vector.y) * sin +
            axis.x * along,
        y:
            vector.y * cos +
            (axis.z * vector.x - axis.x * vector.z) * sin +
            axis.y * along,
        z:
            vector.z * cos +
            (axis.x * vector.y - axis.y * vector.x) * sin +
            axis.z * along,
    };
}
