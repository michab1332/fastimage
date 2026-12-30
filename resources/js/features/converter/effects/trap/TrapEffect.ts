import { drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, ease, easeOut, easeOutBack, random } from '../easing';
import { castAt, SignCaster } from '../signs/SignCaster';
import { aimCamera, createMeshProgram, pushVertex } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import type { Vector } from '../vector';
import { drawCircle } from './drawCircle';
import fragment from './trap.frag.glsl?raw';

/** What a triangle shows; strips of the photo have their height there instead. */
const surfaces = { circle: 2, curtain: 3, chain: 4, mote: 5 };

/** In seconds. */
const caughtAt = 1.95;
const chainedAt = 2.15;
const sinkLasts = 1.05;
/** Parts of the last phase. */
const risenAt = 0.56;
const freedAt = 0.94;

const stripCount = 13;
const chainCount = 6;
const moteCount = 40;
/** How steeply the camera looks down at the circle, in radians. */
const steepness = 0.52;

const color = '178 104 255';

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** Sizes of the trap, in CSS pixels. */
type Trap = {
    radius: number;
    /** From the middle of the photo down to the middle of the circle. */
    floor: number;
    /** How much the photo shrinks to fit in. */
    scale: number;
};

/**
 * A circle of runes lights up on the floor, chains catch the photo and drag it
 * under strip by strip. Turning the other way, it gives back the converted one.
 */
export class TrapEffect implements ConversionEffect {
    readonly durations = { destroy: 3.8, hold: 1, rebuild: 2.7 };

    private readonly program = createMeshProgram(fragment);
    private readonly caster = new SignCaster({
        glyph: 'trap',
        color,
        bends: [0.95, 0.1, 0.1, 0.15, 1.15],
    });
    private clock = 0;
    private spin = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
        this.program.setExtraTexture('uCircle', drawCircle());
    }

    update({ phase, progress, result, rect }: Scene, seconds: number) {
        this.clock += seconds;
        this.spin +=
            seconds *
            (phase === 'rebuild'
                ? mix(0.35, -5, ease(between(progress, 0, 0.2)))
                : 0.35);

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
        const isRebuilding = phase === 'rebuild';
        const trap = trapSize(scene);
        const opened = isRebuilding
            ? 1 - ease(between(progress, risenAt + 0.08, 0.9))
            : ease(between(this.clock, castAt, castAt + 0.55));
        const caught = isRebuilding
            ? 1 - ease(between(progress, risenAt, freedAt))
            : ease(between(this.clock, castAt + 0.15, caughtAt));

        drawDarkness(
            scene,
            isRebuilding
                ? 1 - ease(between(progress, 0.66, 1))
                : ease(between(this.clock, 0, 0.6)),
            '13 6 24',
        );
        drawBar(context, rect);

        aimCamera(program, scene, Math.max(rect.width, rect.height) * 2.4);
        program.setUniform('uConverted', isRebuilding ? 1 : 0);
        program.setUniform('uTrapped', caught);
        program.setUniform('uDrawn', isRebuilding ? 1 : opened);
        program.setUniform(
            'uPower',
            isRebuilding
                ? opened * (1 + between(progress, 0, 0.12) * 0.5)
                : 1 +
                      0.6 *
                          Math.exp(-Math.abs(this.clock - caughtAt - 0.05) * 5),
        );
        program.setUniform('uSpin', this.spin);
        program.setUniform('uTime', this.clock);

        const floor: number[] = [];
        const strips: number[] = [];
        const lights: number[] = [];

        addFloor(floor, trap, isRebuilding ? opened : 1);
        this.addStrips(strips, scene, trap, caught);
        this.addChains(lights, scene, trap);
        addCurtain(lights, trap, isRebuilding ? opened : 1);
        this.addMotes(lights, trap, opened);

        if (opened > 0) {
            gl.depthMask(false);
            program.drawTriangles(floor);
            gl.depthMask(true);
        }

        program.drawTriangles(strips);

        if (opened > 0) {
            gl.depthMask(false);
            program.drawTriangles(lights);
            gl.depthMask(true);
        }

        context.drawImage(program.canvas, 0, 0, width, height);

        if (phase === 'destroy') {
            this.caster.draw(scene, elapsed);
        }
    }

    dispose() {
        this.program.dispose();
        this.caster.dispose();
    }

    /** How much of a strip is under the floor, from 0 to 1. */
    private sunk(strip: number, { phase, progress }: Scene): number {
        if (phase === 'rebuild') {
            const from = 0.1 + random(strip + 0.7) * 0.18;

            return 1 - easeOutBack(between(progress, from, from + 0.26));
        }

        const from = chainedAt + 0.1 + random(strip) * 0.4;
        const time = between(this.clock, from, from + sinkLasts);
        // Three pulls with a short rest after each of them.
        const pull = time * 3;
        const jerked = (Math.floor(pull) + ease(pull % 1)) / 3;
        // Now and then a strip tries to get out.
        const struggle =
            Math.max(Math.sin(this.clock * 3.1 + strip * 2.4), 0) ** 3 *
            (0.18 + random(strip + 0.4) * 0.24);

        return Math.min(jerked, 1) - struggle * between(jerked, 0.9, 1);
    }

    private addStrips(
        vertices: number[],
        scene: Scene,
        trap: Trap,
        caught: number,
    ) {
        const { rect } = scene;
        const scale = mix(1, trap.scale, caught);
        const width = rect.width * scale;
        const height = rect.height * scale;
        const stripWidth = width / stripCount;
        const isRebuilding = scene.phase === 'rebuild';
        // It is thrown up a little on its way into the trap.
        const jump = Math.sin(caught * Math.PI) * (isRebuilding ? 0 : 0.12);

        for (let strip = 0; strip < stripCount; strip++) {
            const sunk = this.sunk(strip, scene);
            const visible = 1 - sunk;

            if (visible <= 0) {
                continue;
            }

            const turn =
                Math.sin(sunk * 7 + strip * 1.7) *
                0.9 *
                between(Math.abs(sunk), 0, 0.3) *
                caught;
            const middle = -width / 2 + (strip + 0.5) * stripWidth;
            const normal = { x: Math.sin(turn), y: 0, z: Math.cos(turn) };
            // The floor holds the end of the strip, so it gets stretched.
            const lowest = Math.min(visible, 1) ** 0.75;
            const at = (side: 0 | 1, up: number) => {
                const x = (side - 0.5) * stripWidth;

                pushVertex(
                    vertices,
                    place(
                        {
                            x: middle + x * Math.cos(turn),
                            y: -(up * visible + jump) * height,
                            z: -x * Math.sin(turn),
                        },
                        mix(rect.height / 2, trap.floor, caught),
                        steepness * caught,
                    ),
                    normal,
                    (strip + side) / stripCount,
                    (1 - up) * lowest,
                    Math.min(up * visible, 1),
                );
            };

            at(0, 1);
            at(1, 1);
            at(1, 0);
            at(0, 1);
            at(1, 0);
            at(0, 0);
        }
    }

    private addChains(vertices: number[], scene: Scene, trap: Trap) {
        const { rect, phase, progress } = scene;
        const thrown = easeOut(
            between(this.clock, chainedAt - 0.22, chainedAt),
        );
        const loose =
            phase === 'rebuild' ? ease(between(progress, 0, 0.14)) : 0;
        const reach = thrown * (1 - loose);

        if (reach <= 0) {
            return;
        }

        const height = rect.height * trap.scale;
        const width = rect.width * trap.scale;
        const down = between(this.clock, chainedAt + 0.2, chainedAt + 1.4);
        const link = trap.radius * 0.075;
        const steps = 14;

        for (let chain = 0; chain < chainCount; chain++) {
            const angle = ((chain + 0.5) / chainCount) * Math.PI * 2;
            const from = {
                x: Math.cos(angle) * trap.radius * 0.93,
                y: 0,
                z: Math.sin(angle) * trap.radius * 0.93,
            };
            const tug = Math.sin(this.clock * 9 + chain * 2) * 0.02;
            const to = {
                x: Math.cos(angle) * width * 0.4 * (1 - down * 0.7),
                y:
                    -height *
                    (0.35 + random(chain) * 0.5 + tug) *
                    (1 - down * 0.8),
                z: 2,
            };
            const length = Math.hypot(to.x - from.x, to.y, to.z - from.z);
            const points = Array.from({ length: steps + 1 }, (_, step) => {
                const t = (step / steps) * reach;
                const sag =
                    Math.sin(t * Math.PI) *
                    (0.05 + down * 0.1) *
                    trap.radius *
                    (1 + Math.sin(this.clock * 6 + chain) * 0.4);

                return place(
                    {
                        x: mix(from.x, to.x, t),
                        y: Math.min(mix(from.y, to.y, t) + sag, 0),
                        z: mix(from.z, to.z, t),
                    },
                    trap.floor,
                );
            });

            addRibbon(vertices, points, link, (length * reach) / link / 1.6);
        }
    }

    /** Sparks that float up from the circle. */
    private addMotes(vertices: number[], trap: Trap, opened: number) {
        for (let mote = 0; mote < moteCount; mote++) {
            const life =
                (this.clock * (0.3 + random(mote) * 0.4) + random(mote + 0.2)) %
                1;
            const angle = random(mote + 0.4) * Math.PI * 2 + life * 1.5;
            const distance = Math.sqrt(random(mote + 0.6)) * trap.radius * 0.95;
            const size =
                trap.radius *
                (0.02 + random(mote + 0.8) * 0.03) *
                Math.sin(life * Math.PI) *
                opened;
            const middle = place(
                {
                    x: Math.cos(angle) * distance,
                    y: -life * trap.radius * 0.95,
                    z: Math.sin(angle) * distance,
                },
                trap.floor,
            );

            addSquare(vertices, surfaces.mote, (x, y) => ({
                x: middle.x + x * size,
                y: middle.y + y * size,
                z: middle.z,
            }));
        }
    }
}

function trapSize({ width, height, rect }: Scene): Trap {
    const radius = Math.min(height * 0.43, width * 0.42);
    const floor = height * 0.17;

    return {
        radius,
        floor,
        scale: Math.min(
            (radius * 1.35) / rect.width,
            (height * 0.62) / rect.height,
            0.8,
        ),
    };
}

/** Looks at a point above the circle from the front and a little from above. */
function place({ x, y, z }: Vector, floor: number, angle = steepness): Vector {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    return { x, y: y * cos + z * sin + floor, z: z * cos - y * sin };
}

const front = { x: 0, y: 0, z: 1 };

function addSquare(
    vertices: number[],
    surface: number,
    at: (x: number, y: number) => Vector,
) {
    for (const [u, v] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
    ] as const) {
        pushVertex(vertices, at(u * 2 - 1, v * 2 - 1), front, u, v, surface);
    }
}

function addFloor(vertices: number[], { radius, floor }: Trap, size: number) {
    addSquare(vertices, surfaces.circle, (x, z) =>
        place({ x: x * radius * size, y: 0, z: z * radius * size }, floor),
    );
}

function addCurtain(vertices: number[], { radius, floor }: Trap, size: number) {
    const sides = 48;
    const at = (side: number, up: number) => {
        const angle = (side / sides) * Math.PI * 2;

        pushVertex(
            vertices,
            place(
                {
                    x: Math.sin(angle) * radius * 0.95 * size,
                    y: -up * radius * 0.75 * size,
                    z: -Math.cos(angle) * radius * 0.95 * size,
                },
                floor,
            ),
            front,
            side / sides,
            up,
            surfaces.curtain,
        );
    };

    for (let side = 0; side < sides; side++) {
        at(side, 0);
        at(side + 1, 0);
        at(side + 1, 1);
        at(side, 0);
        at(side + 1, 1);
        at(side, 1);
    }
}

/** A band that always faces the viewer; the shader paints links on it. */
function addRibbon(
    vertices: number[],
    points: Vector[],
    width: number,
    links: number,
) {
    const edges = points.map((point, index) => {
        const before = points[index - 1] ?? point;
        const after = points[index + 1] ?? point;
        const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
        const across = {
            x: (-(after.y - before.y) / length) * width,
            y: ((after.x - before.x) / length) * width,
        };

        return [-1, 1].map((side) => ({
            x: point.x + across.x * side,
            y: point.y + across.y * side,
            z: point.z,
        }));
    });

    for (let index = 0; index < edges.length - 1; index++) {
        for (const [step, side] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
        ] as const) {
            pushVertex(
                vertices,
                edges[index + step]![side]!,
                front,
                ((index + step) / (edges.length - 1)) * links,
                side,
                surfaces.chain,
            );
        }
    }
}
