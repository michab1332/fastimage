import { barHeight, barY, drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, clamp, ease, easeOut, easeOutBack, random } from '../easing';
import { middleOf, shatter } from '../glass/shatter';
import type { Point } from '../glass/shatter';
import { aimCamera, createMeshProgram, pushVertex } from '../solids';
import type { ConversionEffect, Rect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import {
    buildLiquid,
    buildMallet,
    flask,
    neckRadius,
    surfaces,
} from './buildProps';
import fragment from './crystals.frag.glsl?raw';

type Crystal = {
    corners: Point[];
    center: Point;
    /** The highest point, off the middle, as in a rough crystal. */
    tip: Vector;
    /** From 0 for the first to grow to 1 for the last. */
    delay: number;
    axis: Vector;
    seed: number;
};

/** In parts of the rebuild phase. */
const grown = 0.36;
const strike = 0.5;
const photoRows = 56;
const photoColumns = 22;
const fullLevel = 0.5;
/** We look at the flask a little from above. */
const pitch = -0.26;

const xAxis = { x: 1, y: 0, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const mallet = buildMallet();

/**
 * The photo melts into a stream, pours into a flask and boils until it turns
 * blue. Then it crystallizes so fast that the glass bursts, and a hammer breaks
 * the crystals off the new photo.
 */
export class CrystalsEffect implements ConversionEffect {
    readonly durations = { destroy: 3.4, hold: 1.8, rebuild: 4 };

    private readonly program = createMeshProgram(fragment);
    private crystals: Crystal[] = [];
    /** Size of the photo at the start; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private clock = 0;
    private waited = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        const { width, height } = rect;
        const middle = { x: width * 0.5, y: height * 0.55 };

        this.program.setPhoto(photo, rect);
        this.size = { width, height };
        this.crystals = shatter(width, height, middle).map((corners, index) =>
            createCrystal(corners, middle, Math.hypot(width, height), index),
        );
    }

    update({ phase, result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase !== 'destroy') {
            this.waited += seconds;
        }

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
        const night = {
            destroy: ease(between(elapsed, 0, 0.8)),
            hold: 1,
            rebuild: 1 - ease(between(progress, 0.72, 0.98)),
        }[phase];

        drawDarkness(scene, night, '7 24 24');
        drawBar(context, rect);

        aimCamera(program, scene, Math.max(rect.width, rect.height) * 2.6);
        program.setUniform('uTime', this.clock);
        program.setUniform('uSize', flaskHeight(scene));
        program.setUniform('uShowsResult', isRebuilding ? 1 : 0);
        program.setUniform('uBlue', ease(between(this.waited, 0.1, 1.5)));
        program.setUniform(
            'uFade',
            isRebuilding ? 1 - between(progress, 0.12, 0.3) : 1,
        );
        program.setUniform('uGleam', between(progress, 0.3, 0.5));

        const solid: number[] = [];
        const clear: number[] = [];

        if (isRebuilding) {
            this.addCrystals(solid, scene);
            this.addMallet(solid, scene);

            if (progress > grown) {
                this.addPhoto(solid, scene);
            }
        } else {
            this.addPhoto(solid, scene);
        }

        this.addLiquid(solid, scene);
        this.addGlass(clear, scene);
        this.addVapor(clear, scene);
        program.drawTriangles(solid);
        gl.depthMask(false);
        program.drawTriangles(clear);
        gl.depthMask(true);

        context.drawImage(program.canvas, 0, 0, width, height);
    }

    dispose() {
        this.program.dispose();
    }

    /** How much of the photo has been poured, from 0 to 1. */
    private poured({ phase, elapsed }: Scene): number {
        return phase === 'destroy' ? between(elapsed, 0.95, 3.25) : 1;
    }

    /** Turns a point of the flask, given in its heights, into pixels from the center. */
    private placeInFlask(point: Vector, scene: Scene): Vector {
        const { rect, phase, elapsed } = scene;
        const size = flaskHeight(scene);
        const ground =
            barY(rect, 0) - barHeight - (rect.y + rect.height / 2) - size * 0.1;
        const arrival =
            phase === 'destroy' ? easeOutBack(between(elapsed, 0.35, 1)) : 1;
        const { x, y, z } = this.turnFlask(
            { x: point.x, y: point.y, z: point.z - 0.5 },
            scene,
        );

        return {
            x: x * size,
            y: ground - size * 0.5 + y * size + (1 - arrival) * size * 1.4,
            z: z * size,
        };
    }

    /** In the flask z goes up, on the screen it comes towards the viewer. */
    private turnFlask({ x, y, z }: Vector, { phase }: Scene): Vector {
        const shiver = phase === 'hold' ? Math.sin(this.clock * 31) * 0.006 : 0;
        const wobble =
            phase === 'destroy' ? 0 : Math.sin(this.clock * 2.6) * 0.035;

        return rotate(
            rotate({ x, y: -z, z: y }, zAxis, wobble + shiver),
            xAxis,
            pitch,
        );
    }

    /** The lower rows of the photo go first: they roll up and run into the neck. */
    private addPhoto(vertices: number[], scene: Scene) {
        const { phase, elapsed } = scene;
        const poured = phase === 'rebuild' ? 0 : this.poured(scene);

        if (poured === 1) {
            return;
        }

        const neck = this.placeInFlask({ x: 0, y: 0, z: 0.94 }, scene);
        const inside = this.placeInFlask({ x: 0, y: 0, z: 0.3 }, scene);
        const size = flaskHeight(scene);
        const lifted =
            phase === 'destroy' ? ease(between(elapsed, 0.2, 1.05)) : 0;
        const sheet = liftedSheet(scene, neck.y, lifted);

        const rows = Array.from({ length: photoRows + 1 }, (_, row) => {
            const v = row / photoRows;
            const late = (1 - v) * 0.52;
            const pulled = ease(between(poured, late, late + 0.48));
            const narrow = ease(clamp(pulled * 1.7));
            const span =
                sheet.width +
                (Math.PI * neckRadius * size - sheet.width) * narrow;
            const curl = Math.max(narrow * Math.PI * 2, 0.0001);
            const radius = span / curl;
            const y = sheet.y + v * sheet.height;
            const twist = pulled * 3.5 + this.clock * 2.4 * pulled;
            const sway =
                Math.sin(this.clock * 5 + v * 9) *
                pulled *
                (1 - pulled) *
                size *
                0.12;

            return {
                pulled,
                points: Array.from(
                    { length: photoColumns + 1 },
                    (_, column) => {
                        const u = column / photoColumns;
                        const angle = (u - 0.5) * curl;
                        const rolled = rotate(
                            {
                                x: Math.sin(angle) * radius,
                                y: 0,
                                z: (Math.cos(angle) - 1 + narrow) * radius,
                            },
                            { x: 0, y: 1, z: 0 },
                            twist,
                        );
                        const normal = rotate(
                            { x: Math.sin(angle), y: 0, z: Math.cos(angle) },
                            { x: 0, y: 1, z: 0 },
                            twist,
                        );

                        return {
                            position: {
                                x: rolled.x + sway,
                                y: y + (inside.y - y) * pulled ** 1.5,
                                z: rolled.z + neck.z * pulled,
                            },
                            normal,
                            u,
                            v,
                        };
                    },
                ),
            };
        });

        for (const [index, row] of rows.entries()) {
            const next = rows[index + 1];

            if (!next || row.pulled > 0.97) {
                continue;
            }

            for (let column = 0; column < photoColumns; column++) {
                const corners = [
                    row.points[column],
                    row.points[column + 1],
                    next.points[column + 1],
                    row.points[column],
                    next.points[column + 1],
                    next.points[column],
                ];

                for (const corner of corners) {
                    if (corner) {
                        pushVertex(
                            vertices,
                            corner.position,
                            corner.normal,
                            corner.u,
                            corner.v,
                            surfaces.photo,
                        );
                    }
                }
            }
        }
    }

    private addLiquid(vertices: number[], scene: Scene) {
        const { phase, progress } = scene;
        const boil = phase === 'destroy' ? 0 : Math.sin(this.clock * 6) * 0.004;
        const level = between(this.poured(scene), 0.4, 1) * fullLevel + boil;

        // The crystals have swallowed it.
        if (level <= 0.02 || (phase === 'rebuild' && progress > 0.13)) {
            return;
        }

        const { side, top } = buildLiquid(level);

        for (const [part, surface] of [
            [side, surfaces.liquid],
            [top, surfaces.liquidTop],
        ] as const) {
            for (const { position, normal, u, v } of part) {
                pushVertex(
                    vertices,
                    this.placeInFlask(position, scene),
                    this.turnFlask(normal, scene),
                    u,
                    v,
                    surface,
                );
            }
        }
    }

    private addGlass(vertices: number[], scene: Scene) {
        const { phase, progress } = scene;
        const seconds =
            phase === 'rebuild'
                ? Math.max(progress - 0.1, 0) * this.durations.rebuild
                : 0;

        if (progress > 0.3 && phase === 'rebuild') {
            return;
        }

        const size = flaskHeight(scene);

        for (let index = 0; index < flask.length; index += 6) {
            const piece = flask.slice(index, index + 6);
            const middle = piece[0]?.normal ?? zAxis;
            const away = this.turnFlask(middle, scene);
            const speed = size * (0.9 + random(index) * 1.3) * seconds;

            for (const { position, normal, u, v } of piece) {
                const { x, y, z } = this.placeInFlask(position, scene);

                pushVertex(
                    vertices,
                    {
                        x: x + away.x * speed,
                        y: y + away.y * speed + size * 1.4 * seconds ** 2,
                        z: z + away.z * speed,
                    },
                    this.turnFlask(
                        rotate(
                            normal,
                            xAxis,
                            seconds * (4 + random(index) * 9),
                        ),
                        scene,
                    ),
                    u,
                    v,
                    surfaces.glass,
                );
            }
        }
    }

    /** Puffs that rise from the neck. */
    private addVapor(vertices: number[], scene: Scene) {
        const size = flaskHeight(scene);
        const mouth = this.placeInFlask({ x: 0, y: 0, z: 1 }, scene);
        const amount =
            scene.phase === 'rebuild'
                ? 1 - between(scene.progress, 0, 0.14)
                : between(this.poured(scene), 0.9, 1);

        for (let puff = 0; puff < 9 && amount > 0; puff++) {
            const life = (this.clock * 0.42 + puff / 9) % 1;
            const radius = size * (0.07 + life * 0.2);
            const x =
                mouth.x + Math.sin(life * 5 + puff * 2) * size * 0.09 * life;
            const y = mouth.y - life * size * 0.62;
            const strength = Math.sin(life * Math.PI) * amount * 0.42;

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
                        x: x + (u - 0.5) * 2 * radius,
                        y: y + (v - 0.5) * 2 * radius,
                        z: mouth.z,
                    },
                    zAxis,
                    u,
                    v,
                    surfaces.vapor + strength,
                );
            }
        }
    }

    private addCrystals(vertices: number[], { rect, progress }: Scene) {
        const { width, height } = this.size;
        const scale = rect.width / width;
        const fallen = Math.max(progress - strike, 0) * this.durations.rebuild;

        for (const crystal of this.crystals) {
            const { corners, center, tip, delay, axis, seed } = crystal;
            const start = 0.07 + delay * (grown - 0.15);
            const size =
                easeOutBack(between(progress, start, start + 0.09)) *
                (1 - ease(between(fallen, 0.55 + seed * 0.4, 1.35)));

            if (size <= 0) {
                continue;
            }

            // Those near the blow come off first.
            const time = Math.max(fallen - delay * 0.22, 0);
            const reach = Math.max(width, height);
            const push = {
                x: axis.y * time * reach * 0.42,
                y: -axis.x * time * reach * 0.3 + time ** 2 * reach * 0.95,
                z: time * reach * (0.3 + seed * 0.5) * (1 - time * 0.4),
            };
            const turn = (vector: Vector) =>
                time === 0
                    ? vector
                    : rotate(vector, axis, time * (2 + seed * 6));
            const place = ({ x, y, z }: Vector): Vector => {
                const turned = turn({
                    x: (x - center.x) * size,
                    y: (y - center.y) * size,
                    z: z * size,
                });

                return {
                    x: (center.x - width / 2 + turned.x + push.x) * scale,
                    y: (center.y - height / 2 + turned.y + push.y) * scale,
                    z: (turned.z + push.z) * scale,
                };
            };
            const addFacet = (facet: [Vector, Vector, Vector]) => {
                const normal = turn(facetNormal(facet));

                for (const corner of facet) {
                    pushVertex(
                        vertices,
                        place(corner),
                        normal,
                        corner.x / width,
                        corner.y / height,
                        surfaces.crystal + seed * 0.45,
                    );
                }
            };
            const rim = tip.z * 0.45;

            for (const [index, corner] of corners.entries()) {
                const next = corners[(index + 1) % corners.length] ?? corner;
                const low = { ...corner, z: 0.5 };
                const nextLow = { ...next, z: 0.5 };
                const high = {
                    x: corner.x + (center.x - corner.x) * 0.16,
                    y: corner.y + (center.y - corner.y) * 0.16,
                    z: rim,
                };
                const nextHigh = {
                    x: next.x + (center.x - next.x) * 0.16,
                    y: next.y + (center.y - next.y) * 0.16,
                    z: rim,
                };

                addFacet([low, nextLow, nextHigh]);
                addFacet([low, nextHigh, high]);
                addFacet([high, nextHigh, tip]);
            }
        }
    }

    /** It swings in from the right, strikes once and goes back. */
    private addMallet(vertices: number[], scene: Scene) {
        const { width, rect, progress } = scene;
        const presence =
            easeOut(between(progress, 0.36, 0.44)) *
            (1 - ease(between(progress, 0.56, 0.68)));

        if (presence === 0) {
            return;
        }

        const size = Math.min(
            width * 0.6,
            Math.sqrt(rect.width * rect.height) * 0.75,
        );
        const back = ease(between(progress, 0.38, 0.455));
        const blow = between(progress, 0.455, strike) ** 2;
        const recoil = ease(between(progress, strike, 0.57));
        // 0 when the head touches the crystals.
        const swing = 0.25 + back * 0.75 - blow + recoil * 0.55;
        const turn = ({ x, y, z }: Vector): Vector => {
            // The head looks at the photo, the handle goes down to the right.
            const standing = { x: y, y: -z, z: -x };

            return rotate(rotate(standing, xAxis, swing * -1.05), zAxis, -0.72);
        };
        const target = {
            x: 0,
            y: rect.height * 0.05,
            z: Math.sqrt(rect.width * rect.height) * 0.07,
        };
        const pivot = {
            x: target.x + 0.61 * size,
            y: target.y + 0.69 * size,
        };

        for (const [part, surface] of [
            [mallet.steel, surfaces.steel],
            [mallet.wood, surfaces.wood],
        ] as const) {
            for (const { position, normal, u, v } of part) {
                const { x, y, z } = turn(position);

                pushVertex(
                    vertices,
                    {
                        x: pivot.x + x * size + (1 - presence) * width * 0.7,
                        y: pivot.y + y * size + (1 - presence) * size * 0.5,
                        z: target.z + (z + 0.2) * size,
                    },
                    turn(normal),
                    u,
                    v,
                    surface,
                );
            }
        }
    }
}

/** Leaves enough room above the flask for the photo. */
function flaskHeight({ rect, width }: Scene): number {
    return Math.min(barY(rect, 0) * 0.59, width * 0.72);
}

/** The photo goes up and gets smaller to hang above the flask. */
function liftedSheet(scene: Scene, neckY: number, amount: number): Rect {
    const { rect } = scene;
    const top = -(rect.y + rect.height / 2) + 16;
    const room = neckY - top - 8;
    const scale =
        1 +
        (Math.min(room / rect.height, (scene.width * 0.7) / rect.width, 1) -
            1) *
            amount;
    const height = rect.height * scale;
    const hangingY = neckY - 8 - height;

    return {
        x: 0,
        y: -rect.height / 2 + (hangingY + rect.height / 2) * amount,
        width: rect.width * scale,
        height,
    };
}

function facetNormal([a, b, c]: [Vector, Vector, Vector]): Vector {
    const one = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const other = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
    const normal = {
        x: one.y * other.z - one.z * other.y,
        y: one.z * other.x - one.x * other.z,
        z: one.x * other.y - one.y * other.x,
    };
    // Every facet looks up from the photo.
    const length =
        (Math.hypot(normal.x, normal.y, normal.z) || 1) *
        (normal.z < 0 ? -1 : 1);

    return {
        x: normal.x / length,
        y: normal.y / length,
        z: normal.z / length,
    };
}

function createCrystal(
    corners: Point[],
    middle: Point,
    reach: number,
    index: number,
): Crystal {
    const center = middleOf(corners);
    const away = { x: center.x - middle.x, y: center.y - middle.y };
    const distance = Math.hypot(away.x, away.y) || 1;
    const first = corners[0] ?? center;
    const height = reach * (0.018 + random(index + 0.3) * 0.05);

    return {
        corners,
        center,
        tip: {
            x: center.x + (first.x - center.x) * 0.35 * random(index + 0.6),
            y: center.y + (first.y - center.y) * 0.35 * random(index + 0.8),
            z: height,
        },
        delay: clamp(distance / (reach * 0.55)),
        axis: { x: -away.y / distance, y: away.x / distance, z: 0 },
        seed: random(index + 0.1),
    };
}
