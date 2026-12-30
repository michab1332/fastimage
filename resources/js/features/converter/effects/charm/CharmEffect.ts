import { drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, ease, easeOutBack } from '../easing';
import { castAt, SignCaster } from '../signs/SignCaster';
import { aimCamera, createMeshProgram, pushVertex } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import fragment from './charm.frag.glsl?raw';
import { drawEye } from './drawEye';

/** What a triangle shows; the shader gets these numbers. */
const surfaces = { photo: 0, result: 2, spiral: 4 };

/** In seconds. */
const charmedAt = 2.2;
/** Parts of the last phase. */
const wokenAt = 0.6;
const bowsAt = 0.68;
const straightAt = 0.92;

const frameCount = 9;
/** Size of the middle one, which has the eyes. */
const innerFrame = 0.4;

const color = '130 255 170';

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * A charm hypnotizes the photo: it grows eyes, splits into frames and sways.
 * The frames turn over to show the converted photo, which wakes up and bows.
 */
export class CharmEffect implements ConversionEffect {
    readonly durations = { destroy: 3.5, hold: 1, rebuild: 3.4 };

    private readonly program = createMeshProgram(fragment);
    private readonly caster = new SignCaster({
        glyph: 'charm',
        color,
        bends: [0.7, 0.1, 0.1, 0.9, 1.05],
    });
    private clock = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, elapsed, progress } =
            scene;
        const { program } = this;
        const { gl } = program;
        const charm = this.charm(scene);
        const backdrop: number[] = [];
        const frames: number[] = [];

        drawDarkness(
            scene,
            phase === 'rebuild'
                ? 1 - ease(between(progress, 0.55, 0.9))
                : ease(between(this.clock, 0, 0.6)),
            '6 20 14',
        );
        drawBar(context, rect);

        aimCamera(program, scene, Math.max(rect.width, rect.height) * 2.4);
        program.setUniform('uCharmed', charm);
        program.setUniform('uTime', this.clock);

        addSpiral(
            backdrop,
            Math.min(width, height) * 0.49 * (0.4 + charm * 0.6),
        );

        for (let frame = 0; frame < frameCount; frame++) {
            this.addFrame(frames, scene, frame, charm);
        }

        gl.depthMask(false);
        program.drawTriangles(backdrop);
        gl.depthMask(true);
        program.drawTriangles(frames);
        context.drawImage(program.canvas, 0, 0, width, height);
        this.drawEyes(scene, charm);

        if (phase === 'destroy') {
            this.caster.draw(scene, elapsed);
        }
    }

    dispose() {
        this.program.dispose();
        this.caster.dispose();
    }

    /** How strongly the spell works, from 0 to 1. */
    private charm({ phase, progress }: Scene): number {
        return phase === 'rebuild'
            ? 1 - ease(between(progress, 0.1, 0.54))
            : ease(between(this.clock, castAt, charmedAt));
    }

    /** The middle turns over first, the others follow. */
    private flip(frame: number, { phase, progress }: Scene): number {
        if (phase !== 'rebuild') {
            return 0;
        }

        const from = 0.04 + frame * 0.034;

        return ease(between(progress, from, from + 0.18)) * Math.PI;
    }

    /** Turns a direction the way a frame is turned. */
    private turn(
        direction: Vector,
        frame: number,
        scene: Scene,
        charm: number,
    ): Vector {
        // Each frame repeats the moves of the one inside it a moment later.
        const time = this.clock - frame * 0.17;
        const flipped = rotate(direction, yAxis, this.flip(frame, scene));
        const leaning = rotate(
            rotate(flipped, yAxis, Math.sin(time * 2.6) * 0.62 * charm),
            xAxis,
            Math.cos(time * 2.1) * 0.4 * charm,
        );
        const swinging = rotate(
            leaning,
            zAxis,
            Math.sin(time * 1.7) * 0.34 * charm,
        );

        return rotate(swinging, xAxis, -bowOf(scene));
    }

    private place(
        point: Vector,
        frame: number,
        scene: Scene,
        charm: number,
    ): Vector {
        const { rect, width, height } = scene;
        const small = Math.min(
            (Math.min(width, height) * 1.02) /
                Math.hypot(rect.width, rect.height),
            0.86,
        );
        const bow = bowOf(scene);
        // Leaning towards the viewer it would get too wide for the stage.
        const lean = 1 - Math.sin(bow) * 0.2;
        const size = mix(1, small, charm) * lean;
        const { x, y, z } = this.turn(point, frame, scene, charm);
        const half = rect.height / 2;

        return {
            x: x * size,
            // It bows with its lower edge on the bar.
            y: y * size + half * (1 - Math.cos(bow) * lean),
            z:
                z * size +
                half * Math.sin(bow) * lean +
                (frameCount - 1 - frame) *
                    Math.min(rect.width, rect.height) *
                    0.022 *
                    charm,
        };
    }

    private addFrame(
        vertices: number[],
        scene: Scene,
        frame: number,
        charm: number,
    ) {
        const { width, height } = scene.rect;
        const sizeOf = (index: number) =>
            index === 0
                ? 0
                : mix(innerFrame, 1, (index - 1) / (frameCount - 1));
        const inner = sizeOf(frame);
        const outer = sizeOf(frame + 1);
        const normal = this.turn(zAxis, frame, scene, charm);
        const surface =
            this.flip(frame, scene) > Math.PI / 2
                ? surfaces.result
                : surfaces.photo;
        const corners = [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.5, 0.5],
            [-0.5, 0.5],
        ] as const;

        for (const [index, corner] of corners.entries()) {
            const next = corners[(index + 1) % corners.length] ?? corner;
            const add = ([x, y]: readonly [number, number], edge: 0 | 1) => {
                const size = edge === 0 ? inner : outer;

                pushVertex(
                    vertices,
                    this.place(
                        { x: x * size * width, y: y * size * height, z: 0 },
                        frame,
                        scene,
                        charm,
                    ),
                    normal,
                    x * size + 0.5,
                    y * size + 0.5,
                    // The middle one has no inner edge that could glow.
                    surface + (frame === 0 ? mix(0.5, 1, edge) : edge),
                );
            };

            add(corner, 0);
            add(corner, 1);
            add(next, 1);
            add(corner, 0);
            add(next, 1);
            add(next, 0);
        }
    }

    private drawEyes(scene: Scene, charm: number) {
        const { context, rect, phase, progress } = scene;
        const isRebuilding = phase === 'rebuild';
        const shown = isRebuilding
            ? 1 - ease(between(progress, 0.92, 0.98))
            : easeOutBack(between(this.clock, 0.12, 0.42));
        const flip = this.flip(0, scene);
        const isAsleep = isRebuilding && flip > Math.PI / 2;
        const awake = between(progress, wokenAt, wokenAt + 0.05);
        const blink = (at: number) =>
            between(Math.abs(this.clock - at), 0, 0.09);
        const drowsy = 0.62 + Math.sin(this.clock * 2.1) * 0.12;
        const open = isAsleep
            ? awake * (1 - bowOf(scene) * 1.6)
            : mix(1, drowsy, charm) * blink(0.72);
        const radius = Math.min(rect.width * 0.085, rect.height * 0.13);
        const normal = this.turn(zAxis, 0, scene, charm);
        const camera = Math.max(rect.width, rect.height) * 2.4;

        for (const side of [-1, 1]) {
            const { x, y, z } = this.place(
                { x: side * radius * 1.25, y: -radius * 0.2, z: 0 },
                0,
                scene,
                charm,
            );
            const depth = 1 - z / camera;

            drawEye(context, {
                x: rect.x + rect.width / 2 + x / depth,
                y: rect.y + rect.height / 2 + y / depth,
                radius: (radius * Math.max(shown, 0)) / depth,
                width: Math.abs(normal.z),
                open: Math.min(Math.max(open, 0), 1),
                charmed: isAsleep ? 0 : ease(between(charm, 0.15, 0.6)),
                look: isAsleep
                    ? { x: 0, y: 0 }
                    : { x: 0.1, y: mix(1, 0.1, between(this.clock, 0.5, 1)) },
                spin: this.clock * 7 * side,
            });
        }
    }
}

/** How far the finished photo leans forward, in radians. */
function bowOf({ phase, progress }: Scene): number {
    if (phase !== 'rebuild') {
        return 0;
    }

    return (
        0.62 *
        ease(between(progress, bowsAt, bowsAt + 0.09)) *
        (1 - ease(between(progress, bowsAt + 0.14, straightAt)))
    );
}

function addSpiral(vertices: number[], radius: number) {
    for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
    ] as const) {
        pushVertex(
            vertices,
            { x: (u * 2 - 1) * radius, y: (v * 2 - 1) * radius, z: 0 },
            zAxis,
            u,
            v,
            surfaces.spiral,
        );
    }
}
