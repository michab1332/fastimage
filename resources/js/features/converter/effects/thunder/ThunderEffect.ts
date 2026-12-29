import { drawBar } from '../bar';
import { between, clamp, ease, easeOut, random } from '../easing';
import { middleOf, shatter } from '../glass/shatter';
import type { Point } from '../glass/shatter';
import { aimCamera, createMeshProgram, pushVertex } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import {
    buildHammer,
    drawEngraving,
    hammerHeight,
    surfaces,
} from './buildHammer';
import { addRibbon, jaggedLine } from './lightning';
import fragment from './thunder.frag.glsl?raw';

type Chunk = {
    corners: Point[];
    center: Point;
    /** Where it hangs above the ground, relative to its place in the slab. */
    offset: Vector;
    axis: Vector;
    angle: number;
    seed: number;
};

/** In seconds. */
const fallStart = 1.05;
const impactTime = 1.65;
/** How far the slab leans back, in radians. */
const lean = 0.98;
const pebbleCount = 46;
/** The fraction tells the shader how deep in the stone it is. */
const stoneBottom = surfaces.stone + 0.4;

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const hammer = buildHammer();
const spread = (range: number) => (Math.random() * 2 - 1) * range;

/**
 * The photo lies down like a slab of stone and a hammer from the sky smashes
 * it. Lightning calls the hammer back and welds the pieces into the new photo.
 */
export class ThunderEffect implements ConversionEffect {
    readonly durations = { destroy: 3, hold: 1.4, rebuild: 3.2 };

    private readonly program = createMeshProgram(fragment);
    private readonly impact: Point = { x: 0.5, y: 0.5 };
    private chunks: Chunk[] = [];
    /** Size of the photo when it broke; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private clock = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        const { width, height } = rect;
        const impact = { x: this.impact.x * width, y: this.impact.y * height };

        this.program.setPhoto(photo, rect);
        this.program.setExtraTexture('uEngraving', drawEngraving());
        this.size = { width, height };
        this.chunks = shatter(width, height, impact).map((corners, index) =>
            createChunk(corners, impact, Math.sqrt(width * height), index),
        );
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
        const isRebuilding = phase === 'rebuild';
        const sinceStrike = this.sinceStrike(scene);
        const camera = Math.max(rect.width, rect.height) * 2.4;
        const storm = {
            destroy: ease(between(elapsed, 0, 0.8)),
            hold: 1,
            rebuild: 1 - ease(between(progress, 0.76, 1)),
        }[phase];

        aimCamera(program, scene, camera);
        program.setUniform('uSize', rect.width, rect.height);
        program.setUniform('uImpact', this.impact.x, this.impact.y);
        program.setUniform('uTime', this.clock);
        program.setUniform('uStorm', storm);
        program.setUniform(
            'uFlash',
            sinceStrike < 0 ? 0 : Math.exp(-sinceStrike * 4.5),
        );
        program.setUniform('uCharge', this.charge(scene));
        program.setUniform('uShadow', this.landed(scene) ** 3);
        program.setUniform(
            'uReveal',
            isRebuilding ? between(progress, 0.24, 0.62) * 1.25 : 0,
        );

        const solid: number[] = [];
        const glowing: number[] = [];

        addSky(solid, scene, camera);
        this.addPlasma(glowing, scene);
        this.addSlab(solid, scene);
        this.addPebbles(solid, scene);
        this.addHammer(solid, scene);
        this.addLightning(glowing, scene);

        program.drawTriangles(solid);
        gl.depthMask(false);
        program.drawTriangles(glowing);
        gl.depthMask(true);

        context.drawImage(program.canvas, 0, 0, width, height);
        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }

    /** Seconds since the last large lightning; negative before the first one. */
    private sinceStrike({ phase, elapsed }: Scene): number {
        switch (phase) {
            case 'destroy':
                return elapsed - impactTime;
            case 'hold':
                return this.durations.destroy - impactTime + elapsed;
            case 'rebuild':
                return elapsed;
        }
    }

    private charge({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return between(elapsed, impactTime, impactTime + 0.12);
            case 'hold':
                return 0.85 + Math.cos(this.clock * 2.1) * 0.15;
            case 'rebuild':
                return 1 - ease(between(progress, 0.5, 0.7));
        }
    }

    /** 0 for a photo that stands, 1 for a slab that lies. */
    private laid({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return ease(between(elapsed, 0.15, 1.15));
            case 'hold':
                return 1;
            case 'rebuild':
                return 1 - ease(between(progress, 0.64, 0.94));
        }
    }

    /** 0 for a whole slab, about 1 for a broken one. */
    private burst({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy': {
                const time = between(elapsed, impactTime, 3);

                // The pieces jump up, then hang a little lower.
                return easeOut(time) + Math.sin(time * Math.PI) * 0.45;
            }
            case 'hold':
                return 1;
            case 'rebuild':
                return 1 - ease(between(progress, 0.2, 0.62));
        }
    }

    /** 0 while the hammer is far in the sky, 1 when it stands on the slab. */
    private landed({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return between(elapsed, fallStart, impactTime) ** 1.7;
            case 'hold':
                return 1;
            case 'rebuild':
                return 1 - between(progress, 0.1, 0.36) ** 1.7;
        }
    }

    /** A wide slab may turn only a little before its corner hits the bar. */
    private get freedom(): number {
        return Math.min(this.size.height / this.size.width, 1);
    }

    /** Turns a direction from the slab the way the camera sees it. */
    private view(direction: Vector, scene: Scene): Vector {
        const laid = this.laid(scene);
        const turned = rotate(
            direction,
            zAxis,
            Math.sin(this.clock * 0.55) * 0.42 * laid * this.freedom,
        );

        return rotate(turned, xAxis, lean * laid);
    }

    /** Moves a point of the slab to where the camera sees it. */
    private place(point: Vector, scene: Scene): Vector {
        const { rect } = scene;
        const laid = this.laid(scene);
        const { x, y, z } = this.view(point, scene);
        const zoom = 1 - laid * 0.27;
        // Makes room for the hammer, but keeps the slab above the bar.
        const sink =
            rect.height * 0.17 - Math.sqrt(rect.width * rect.height) * 0.04;
        const since = this.sinceStrike(scene);
        const shake =
            since < 0 || scene.phase === 'rebuild'
                ? 0
                : Math.exp(-since * 6) *
                  Math.sin(since * 55) *
                  Math.min(rect.width, rect.height) *
                  0.022;

        return {
            x: x * zoom + shake * 0.4,
            y: y * zoom + sink * laid + shake,
            z: z * zoom,
        };
    }

    private addSlab(vertices: number[], scene: Scene) {
        const { width, height } = this.size;
        const scale = scene.rect.width / width;
        const thickness = Math.sqrt(width * height) * 0.075;
        const burst = this.burst(scene);

        for (const chunk of this.chunks) {
            const { corners, center, offset, axis, angle, seed } = chunk;
            const float =
                Math.sin(this.clock * 1.8 + seed * 2.4) *
                offset.z *
                0.16 *
                burst;
            const turn = (point: Vector) =>
                burst === 0 ? point : rotate(point, axis, angle * burst);
            const place = ({ x, y }: Point, z: number): Vector => {
                const turned = turn({ x: x - center.x, y: y - center.y, z });

                return this.place(
                    {
                        x:
                            (center.x -
                                width / 2 +
                                turned.x +
                                offset.x * burst) *
                            scale,
                        y:
                            (center.y -
                                height / 2 +
                                turned.y +
                                offset.y * burst) *
                            scale,
                        z: (turned.z + offset.z * burst + float) * scale,
                    },
                    scene,
                );
            };
            const add = (
                point: Point,
                z: number,
                normal: Vector,
                surface: number,
            ) =>
                pushVertex(
                    vertices,
                    place(point, z),
                    normal,
                    point.x / width,
                    point.y / height,
                    surface,
                );
            const front = this.view(turn(zAxis), scene);

            for (const [index, corner] of corners.entries()) {
                const next = corners[(index + 1) % corners.length] ?? corner;
                const length =
                    Math.hypot(next.x - corner.x, next.y - corner.y) || 1;
                const side = this.view(
                    turn({
                        x: (next.y - corner.y) / length,
                        y: (corner.x - next.x) / length,
                        z: 0,
                    }),
                    scene,
                );
                // Broken stone narrows downwards.
                const under = (point: Point): Point => ({
                    x: point.x + (center.x - point.x) * 0.16 * burst,
                    y: point.y + (center.y - point.y) * 0.16 * burst,
                });

                add(center, 0, front, surfaces.photo);
                add(corner, 0, front, surfaces.photo);
                add(next, 0, front, surfaces.photo);

                add(corner, 0, side, surfaces.stone);
                add(next, 0, side, surfaces.stone);
                add(under(next), -thickness, side, stoneBottom);
                add(corner, 0, side, surfaces.stone);
                add(under(next), -thickness, side, stoneBottom);
                add(under(corner), -thickness, side, stoneBottom);
            }
        }
    }

    /** Small stones jump out of the hole and fall back. */
    private addPebbles(vertices: number[], scene: Scene) {
        const since = this.sinceStrike(scene);

        if (scene.phase === 'rebuild' || since < 0 || since > 1.5) {
            return;
        }

        const { rect } = scene;
        const reach = Math.sqrt(rect.width * rect.height);

        for (let pebble = 1; pebble <= pebbleCount; pebble++) {
            const angle = random(pebble) * Math.PI * 2;
            const speed = 0.25 + random(pebble + 0.2) * 0.65;
            const jump = 1.1 + random(pebble + 0.4) * 1.3;
            const height = jump * since - 2.6 * since ** 2;
            const size =
                reach *
                (0.006 + random(pebble + 0.6) * 0.012) *
                (1 - between(since, 1, 1.5));
            const middle = {
                x: Math.cos(angle) * speed * since * reach,
                y: Math.sin(angle) * speed * since * reach,
                z: Math.max(height, 0) * reach * 0.6,
            };
            const axis = { x: Math.cos(angle), y: Math.sin(angle), z: 0 };

            addPebble(vertices, size, (corner) => {
                const turned = rotate(corner, axis, since * 9 + pebble);

                return {
                    position: this.place(
                        {
                            x: middle.x + turned.x,
                            y: middle.y + turned.y,
                            z: middle.z + turned.z,
                        },
                        scene,
                    ),
                    normal: this.view(
                        {
                            x: turned.x / size,
                            y: turned.y / size,
                            z: turned.z / size,
                        },
                        scene,
                    ),
                };
            });
        }
    }

    /** Places a point of the hammer, given in lengths of its head. */
    private hammerPoint(point: Vector, scene: Scene): Vector {
        const { rect, height } = scene;
        const size = hammerSize(scene);
        const away = 1 - this.landed(scene);
        const reach = Math.max(rect.width, rect.height);
        const { x, y, z } = this.turnHammer(
            // It spins around the middle, not around the end.
            { x: point.x, y: point.y, z: point.z - 0.5 },
            scene,
        );
        const rest = this.place(
            {
                x: (this.impact.x - 0.5) * rect.width,
                y: (this.impact.y - 0.5) * rect.height,
                z: 0.47 * size,
            },
            scene,
        );

        return {
            x: rest.x + x * size + away * reach * 0.55,
            y: rest.y + y * size - away * height * 0.72,
            z: rest.z + z * size - away * reach * 1.7,
        };
    }

    private turnHammer(direction: Vector, scene: Scene): Vector {
        const away = 1 - this.landed(scene);
        const leaning = rotate(
            rotate(direction, yAxis, 0.16 + away * Math.PI * 4),
            xAxis,
            0.1,
        );

        return this.view(rotate(leaning, zAxis, 0.42), scene);
    }

    private addHammer(vertices: number[], scene: Scene) {
        if (this.landed(scene) === 0) {
            return;
        }

        for (const { position, normal, u, v, surface } of hammer) {
            pushVertex(
                vertices,
                this.hammerPoint(position, scene),
                this.turnHammer(normal, scene),
                u,
                v,
                surface,
            );
        }
    }

    /** Light under the slab that shows through the cracks. */
    private addPlasma(vertices: number[], scene: Scene) {
        const { rect } = scene;
        const depth = Math.sqrt(rect.width * rect.height) * -0.08;
        const normal = this.view(zAxis, scene);

        if (this.charge(scene) === 0) {
            return;
        }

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
                this.place(
                    {
                        x: (u - 0.5) * rect.width,
                        y: (v - 0.5) * rect.height,
                        z: depth,
                    },
                    scene,
                ),
                normal,
                u,
                v,
                surfaces.plasma,
            );
        }
    }

    private addLightning(vertices: number[], scene: Scene) {
        const { rect, phase, height, progress } = scene;
        const since = this.sinceStrike(scene);
        const size = hammerSize(scene);
        const shape = Math.floor(this.clock * 11);

        if (since < 0) {
            return;
        }

        const strength = clamp(1 - since / 0.55) ** 0.7;

        if (strength > 0) {
            const top = this.hammerPoint({ x: 0, y: 0, z: 1.45 }, scene);
            const cloud = {
                x: top.x + size * 0.5,
                y: -(rect.y + rect.height / 2) - height * 0.05,
                z: top.z - size,
            };
            const bolt = jaggedLine(cloud, top, 0.13, shape);

            addRibbon(vertices, bolt, size * 0.17, strength);

            for (const start of [5, 8, 11]) {
                const from = bolt[start] ?? cloud;
                const side = random(shape + start) > 0.5 ? 1 : -1;

                addRibbon(
                    vertices,
                    jaggedLine(
                        from,
                        {
                            x:
                                from.x +
                                side * size * (0.3 + random(start) * 0.4),
                            y: from.y + size * 0.55,
                            z: from.z,
                        },
                        0.16,
                        shape + start,
                    ),
                    size * 0.075,
                    strength * 0.8,
                );
            }
        }

        // Sparks crawl from the hammer over the slab.
        const calm = phase === 'rebuild' ? 1 - between(progress, 0.08, 0.2) : 1;

        for (let spark = 0; spark < 5; spark++) {
            const time = this.clock * 1.5 + spark * 0.37;
            const life = time % 1;
            const seed = Math.floor(time) * 7.3 + spark * 13;
            const angle = random(seed) * Math.PI * 2;
            const far = 0.2 + random(seed + 0.5) * 0.24;
            const from = this.hammerPoint(
                {
                    x: Math.cos(angle) * 0.45,
                    y: Math.sin(angle) * 0.25,
                    z: 0.15 + random(seed + 0.7) * 0.3,
                },
                scene,
            );
            const to = this.place(
                {
                    x: Math.cos(angle) * far * rect.width,
                    y: Math.sin(angle) * far * rect.height,
                    z: size * 0.06,
                },
                scene,
            );

            addRibbon(
                vertices,
                jaggedLine(from, to, 0.2, seed + shape * 0.61),
                size * 0.05,
                Math.sin(life * Math.PI) * calm * 0.95,
            );
        }
    }
}

/** The length of the head. */
function hammerSize({ width, height, rect }: Scene): number {
    return Math.min(
        width * 0.46,
        (height * 0.56) / hammerHeight,
        Math.sqrt(rect.width * rect.height) * 0.5,
    );
}

/** Covers the whole stage, far behind everything else. */
function addSky(
    vertices: number[],
    { width, height, rect }: Scene,
    camera: number,
) {
    const depth = 1.95;
    const left = -(rect.x + rect.width / 2) * depth;
    const top = -(rect.y + rect.height / 2) * depth;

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
            {
                x: left + u * width * depth,
                y: top + v * height * depth,
                z: (1 - depth) * camera,
            },
            zAxis,
            u,
            v,
            surfaces.sky,
        );
    }
}

/** An octahedron. */
function addPebble(
    vertices: number[],
    size: number,
    place: (corner: Vector) => { position: Vector; normal: Vector },
) {
    for (const x of [-size, size]) {
        for (const y of [-size, size]) {
            for (const z of [-size, size]) {
                for (const corner of [
                    { x, y: 0, z: 0 },
                    { x: 0, y, z: 0 },
                    { x: 0, y: 0, z },
                ]) {
                    const { position, normal } = place(corner);

                    pushVertex(
                        vertices,
                        position,
                        normal,
                        0.5,
                        0.5,
                        surfaces.stone,
                    );
                }
            }
        }
    }
}

function createChunk(
    corners: Point[],
    impact: Point,
    reach: number,
    seed: number,
): Chunk {
    const center = middleOf(corners);
    const away = { x: center.x - impact.x, y: center.y - impact.y };
    const distance = Math.hypot(away.x, away.y) || 1;
    const force = clamp(1 - distance / (reach * 0.72)) ** 1.6;
    const push = (0.02 + force * 0.06) * reach;

    return {
        corners,
        center,
        seed,
        offset: {
            x: (away.x / distance) * push,
            y: (away.y / distance) * push,
            z: (0.006 + Math.random() * 0.12 * force) * reach,
        },
        // The side nearer to the hammer goes down.
        axis: { x: -away.y / distance, y: away.x / distance, z: 0 },
        angle: -(0.06 + force * 0.5) + spread(0.1),
    };
}
