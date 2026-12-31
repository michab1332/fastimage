import { drawBar } from '../bar';
import { between, ease, easeOut, random } from '../easing';
import { addPaper } from '../figure/addPaper';
import animal from '../figure/animal.glsl?raw';
import { drawFingers } from '../figure/drawFingers';
import { drawShadow } from '../figure/drawShadow';
import { FigurePainter, placeFigure } from '../figure/FigurePainter';
import { Layer } from '../figure/Layer';
import fragment from '../figure/paper.frag.glsl?raw';
import { at, setAnimal } from '../figure/setAnimal';
import type { AnimalPose } from '../figure/setAnimal';
import { edgeOn, turnedPhoto } from '../figure/turnedPhoto';
import { aimCamera, createMeshProgram } from '../solids';
import type { ConversionEffect, Rect, Scene } from '../types';
import type { Vector } from '../vector';
import { drawBubbles, drawDrop, drawSparkle } from './drawWater';
import { carrying, proud, scrubbing, standing, straining } from './poses';
import raccoon from './raccoon.glsl?raw';
import tub from './tub.glsl?raw';

/** Drawings per second: fewer while the raccoon scrubs. */
const calmRate = 12;
const wildRate = 9;

/** Moments of the first phase, in seconds. */
const arrivedAt = 0.95;
const dropsTubAt = 1.12;
const grabsAt = 1.25;
const holdsAt = 1.7;
const scrubsAt = 2.1;

/** Moments of the last phase, in seconds. */
const wringsAt = 0.3;
const pausesAt = 1.35;
const snapsAt = 1.55;
/** Everything stands still for a moment when the photo cracks like a whip. */
const freezeLasts = 0.1;
const returnsAt = 1.9;
const standsAt = 2.35;
const liftsTubAt = 2.95;
const leavesAt = 3.1;
const goneAt = 3.85;

const paws: [string, string] = ['rgb(64 57 69)', 'rgb(33 26 33)'];

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

type Place = (u: number, v: number) => Vector;

/** Sizes of the scene in CSS pixels. */
type Layout = {
    x: number;
    ground: number;
    /** Height of the raccoon. */
    size: number;
    /** The photo while it is in the paws. */
    sheet: { width: number; height: number };
};

/** One drawing: the raccoon, its tub and the photo in its paws. */
type Shot = {
    pose: AnimalPose;
    x: number;
    stretch: number;
    isFacingRight: boolean;
    tub: { x: number; lift: number };
    /** The photo in the paws; nothing while it stands on the bar or moves. */
    held: { place: Place; grips: Vector[] } | null;
};

/**
 * A raccoon runs in with a tub, scrubs the photo in foam, wrings it out and
 * cracks it like a whip, which leaves the new photo, clean and flat.
 */
export class LaundryEffect implements ConversionEffect {
    readonly durations = { destroy: 4.3, hold: 1, rebuild: 4 };

    private readonly program = createMeshProgram(fragment);
    private readonly painter = new FigurePainter(
        [animal, raccoon].join('\n'),
        setAnimal({ hips: 0.2, chest: 0.16, tail: 0.085 }),
    );
    private readonly tubPainter = new FigurePainter(
        tub,
        (program, { foam }: { foam: number }) =>
            program.setUniform('uFoam', foam),
    );
    /** Kept as a picture, because it looks the same for many frames. */
    private tub: ImageBitmap | null = null;
    private tubKey = '';
    private readonly layer = new Layer();
    private clock = 0;
    private shot: Shot | null = null;
    private shotKey = '';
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
        const { context, rect, phase, elapsed } = scene;
        const layout = layOut(scene);
        const { ground, size } = layout;
        const isEnding = phase === 'rebuild';
        const { shot, key, number, isWild } = this.currentShot(scene, layout);
        const moving = this.movingPhoto(scene, layout);
        const foam = isEnding
            ? 1 - between(elapsed, 0.2, 2.6)
            : between(this.clock, scrubsAt - 0.15, scrubsAt + 0.9);
        // Foam grows in a few steps, like everything else here.
        const steppedFoam = Math.ceil(foam * 5) / 5;

        context.save();

        if (isWild) {
            context.translate(
                (random(number) - 0.5) * size * 0.02,
                (random(number + 0.5) - 0.5) * size * 0.015,
            );
        }

        drawBar(context, rect);

        if (moving && !moving.isInFront) {
            this.drawPhoto(context, scene, moving.place, moving.looseness);
        }

        this.layer.draw(context, scene, [key, steppedFoam].join(), (layer) => {
            const { x, held, tub } = shot;
            // While it is scrubbed, the photo goes into the tub.
            const isInTub = !isEnding || elapsed < 0.12;

            drawShadow(layer, { x, y: ground, size, lift: 0 });
            this.painter.draw(layer, shot.pose, {
                x,
                y: ground,
                size,
                stretch: shot.stretch,
                isFacingRight: shot.isFacingRight,
            });

            if (held && isInTub) {
                this.drawHeld(layer, scene, layout, held);
            }

            this.drawTub(layer, layout, tub, steppedFoam);

            if (held && !isInTub) {
                this.drawHeld(layer, scene, layout, held);
            }
        });

        if (moving?.isInFront) {
            this.drawPhoto(context, scene, moving.place, moving.looseness);
        }

        this.drawWater(scene, layout, foam);
        context.restore();
    }

    dispose() {
        this.program.dispose();
        this.painter.dispose();
        this.tubPainter.dispose();
        this.tub?.close();
    }

    private currentShot(scene: Scene, layout: Layout) {
        const { phase, elapsed, width, height } = scene;
        const isEnding = phase === 'rebuild';
        const time = isEnding ? elapsed : this.clock;
        const isWild = isEnding
            ? time > wringsAt && time < pausesAt
            : time >= scrubsAt;
        const rate = isWild ? wildRate : calmRate;
        const number = Math.floor(time * rate + 0.001);
        const key = [isEnding, isWild, number, width, height].join();

        if (!this.shot || key !== this.shotKey) {
            this.shotKey = key;
            this.shot = isEnding
                ? finishingShot(number / rate, number, scene, layout)
                : washingShot(number / rate, number, scene, layout);
        }

        return { shot: this.shot, key, number, isWild };
    }

    /** The photo while it stands on the bar or flies from there or back. */
    private movingPhoto(scene: Scene, layout: Layout) {
        const { rect, phase, elapsed } = scene;

        if (phase !== 'rebuild') {
            const grabbed = between(this.clock, grabsAt, holdsAt);

            return grabbed < 1
                ? {
                      place: turnedPhoto(rect, inspected(layout), grabbed),
                      isInFront: grabbed > edgeOn,
                      looseness: grabbed,
                  }
                : null;
        }

        if (elapsed < returnsAt) {
            return null;
        }

        const back = between(elapsed, returnsAt, standsAt);
        const since = elapsed - standsAt;
        const squash =
            since > 0 ? Math.exp(-since * 9) * Math.sin(since * 26) * 0.08 : 0;
        const place = turnedPhoto(cracked(layout), rect, back);
        const floor = rect.y + rect.height;

        return {
            place: (u: number, v: number) => {
                const point = place(u, v);

                return {
                    ...point,
                    y: floor - (floor - point.y) * (1 - squash),
                };
            },
            isInFront: back < edgeOn,
            looseness: 1 - back,
        };
    }

    private drawHeld(
        context: CanvasRenderingContext2D,
        scene: Scene,
        { size }: Layout,
        { place, grips }: NonNullable<Shot['held']>,
    ) {
        this.drawPhoto(context, scene, place, 1);

        for (const [index, { x, y }] of grips.entries()) {
            const side = index === 0 ? -1 : 1;

            drawFingers(context, {
                x: x + side * size * 0.03,
                y,
                size: size * 0.9,
                angle: (side * Math.PI) / 2,
                colors: paws,
            });
        }
    }

    private drawPhoto(
        context: CanvasRenderingContext2D,
        scene: Scene,
        place: Place,
        looseness: number,
    ) {
        const { width, height, rect, phase, elapsed } = scene;
        const { program } = this;
        const vertices: number[] = [];

        aimCamera(program, scene, Math.max(rect.width, rect.height) * 2.4);
        program.setUniform(
            'uConverted',
            phase === 'rebuild' && elapsed >= snapsAt ? 1 : 0,
        );
        program.setUniform('uLoose', looseness);
        addPaper(vertices, (u, v) => {
            const { x, y, z } = place(u, v);

            return {
                x: x - rect.x - rect.width / 2,
                y: y - rect.y - rect.height / 2,
                z,
            };
        });
        program.drawTriangles(vertices);
        context.drawImage(program.canvas, 0, 0, width, height);
    }

    private drawTub(
        context: CanvasRenderingContext2D,
        { ground, size }: Layout,
        { x, lift }: Shot['tub'],
        foam: number,
    ) {
        const key = [foam, size].join();

        if (!this.tub || key !== this.tubKey) {
            this.tub?.close();
            this.tub = this.tubPainter.picture({ foam }, size);
            this.tubKey = key;
        }

        placeFigure(context, this.tub, { x, y: ground - lift, size });
    }

    private drawWater(scene: Scene, layout: Layout, foam: number) {
        const { context, rect, phase, elapsed } = scene;
        const { x, ground, size, sheet } = layout;
        const isEnding = phase === 'rebuild';

        if (foam > 0) {
            drawBubbles(
                context,
                { x, y: ground - size * 0.36, size },
                this.clock,
                foam,
            );
        }

        if (!isEnding) {
            return;
        }

        // Out of the twisted photo and down into the tub.
        if (elapsed > wringsAt + 0.15 && elapsed < pausesAt + 0.3) {
            for (let drop = 0; drop < 12; drop++) {
                const age = (elapsed * 1.9 + random(drop)) % 1;

                drawDrop(context, {
                    x: x + (random(drop + 0.4) - 0.5) * size * 0.34,
                    y: ground - size * 0.54 + age ** 2 * size * 0.26,
                    radius: size * (0.01 + random(drop + 0.7) * 0.012),
                    angle: 0,
                });
            }
        }

        const splash = elapsed - snapsAt - freezeLasts;

        if (elapsed >= snapsAt && splash < 0.5) {
            const t = Math.max(splash, 0) / 0.5;

            for (let drop = 0; drop < 22; drop++) {
                const angle = (drop / 22) * Math.PI * 2 + random(drop) * 0.3;
                const reach = 0.55 + easeOut(t) * (0.35 + random(drop) * 0.5);

                drawDrop(context, {
                    x: x + Math.cos(angle) * reach * sheet.width * 1.1,
                    y:
                        ground -
                        size * 0.68 +
                        Math.sin(angle) * reach * size * 0.5 +
                        t ** 2 * size * 0.2,
                    radius:
                        size * (0.014 + random(drop + 0.6) * 0.016) * (1 - t),
                    angle: angle - Math.PI / 2,
                });
            }
        }

        for (const [index, place] of [
            { u: 0.9, v: 0.12 },
            { u: 0.12, v: 0.2 },
            { u: 0.8, v: 0.72 },
        ].entries()) {
            const age = between(
                elapsed,
                standsAt + index * 0.16,
                standsAt + 0.5 + index * 0.16,
            );

            drawSparkle(context, {
                x: rect.x + rect.width * place.u,
                y: rect.y + rect.height * place.v,
                radius: Math.sin(age * Math.PI) * size * (0.11 - index * 0.022),
            });
        }
    }
}

function layOut({ width, height, rect }: Scene): Layout {
    const ground = rect.y + rect.height + 1;
    const size = Math.min(height * 0.62, width * 0.56, ground * 0.72);
    const scale = Math.min(
        (size * 0.56) / rect.width,
        (size * 0.46) / rect.height,
    );

    return {
        x: width / 2,
        ground,
        size,
        sheet: {
            width: Math.max(rect.width * scale, size * 0.3),
            height: Math.max(rect.height * scale, size * 0.22),
        },
    };
}

/** Held in front of the raccoon, for a look at how dirty it is. */
const inspected = ({ x, ground, size, sheet }: Layout): Rect => ({
    x: x - sheet.width / 2,
    y: ground - size * 0.36 - sheet.height,
    ...sheet,
});

/** Stretched between the paws, above the tub. */
const cracked = ({ x, ground, size, sheet }: Layout): Rect => ({
    x: x - sheet.width * 0.65,
    y: ground - size * 0.4 - sheet.height * 1.1,
    width: sheet.width * 1.3,
    height: sheet.height * 1.3,
});

/** Paws at two places of the stage. */
const pawsAt = (
    grips: Vector[],
    { x, ground, size }: Layout,
): AnimalPose['front'] => {
    const [left, right] = grips.map((grip) =>
        at((grip.x - x) / size, (ground - grip.y) / size, 0.28),
    );

    return [left!, right!];
};

/** The middle of the left and of the right edge. */
const gripsOf = ({ x, y, width, height }: Rect, from = 0.5): Vector[] => [
    at(x, y + height * from),
    at(x + width, y + height * from),
];

const flat =
    ({ x, y, width, height }: Rect): Place =>
    (u, v) => ({ x: x + u * width, y: y + v * height, z: 0 });

function washingShot(
    time: number,
    number: number,
    { width }: Scene,
    layout: Layout,
): Shot {
    const { x, size } = layout;
    const shot: Shot = {
        pose: standing,
        x,
        stretch: 1,
        isFacingRight: false,
        tub: { x, lift: 0 },
        held: null,
    };

    if (time < arrivedAt) {
        const stride = time * 3.2;
        const now = mix(
            width + size * 0.8,
            x,
            easeOut(between(time, 0.05, arrivedAt)),
        );

        return {
            ...shot,
            x: now,
            pose: carrying(stride),
            tub: {
                x: now,
                lift:
                    size *
                    (1.03 + Math.abs(Math.sin(stride * Math.PI * 2)) * 0.04),
            },
        };
    }

    if (time < grabsAt) {
        const drop = between(time, arrivedAt, dropsTubAt);

        return {
            ...shot,
            stretch: drop < 1 ? 1.06 : 0.9,
            pose: {
                ...standing,
                front: [at(-0.36, 0.6, 0.2), at(0.36, 0.6, 0.2)],
                lid: 0,
            },
            tub: { x, lift: size * (1 - drop ** 2) },
        };
    }

    const sheet = inspected(layout);

    if (time < holdsAt) {
        return {
            ...shot,
            stretch: 1.05,
            pose: {
                ...standing,
                front: [at(-0.38, 0.8, 0.2), at(0.38, 0.8, 0.2)],
                lookY: 0.4,
                lid: 0,
                mouth: 0.4,
            },
        };
    }

    if (time < scrubsAt) {
        // It cannot believe how dirty this photo is.
        const grips = gripsOf(sheet);

        return {
            ...shot,
            held: { place: flat(sheet), grips },
            pose: {
                ...standing,
                head: at(0, 0.84, 0.02),
                headPitch: -0.2,
                headRoll: number % 2 === 0 ? 0.08 : -0.08,
                lookY: -0.7,
                lid: 0.55,
                ears: 0.6,
                front: pawsAt(grips, layout),
            },
        };
    }

    return { ...shot, ...scrub(number, layout) };
}

function scrub(
    number: number,
    layout: Layout,
): Pick<Shot, 'pose' | 'held' | 'stretch'> {
    const { ground, x, size, sheet } = layout;
    const isUp = number % 2 === 0;
    const isLeft = number % 4 < 2;
    const height = Math.max(sheet.height, size * 0.4);
    const area: Rect = {
        x: x - sheet.width / 2 + (isLeft ? -0.05 : 0.05) * size,
        y: ground - size * (isUp ? 0.62 : 0.43),
        width: sheet.width,
        height,
    };
    const tilt = (isLeft ? 1 : -1) * size * 0.06;
    const place: Place = (u, v) => {
        const crease =
            Math.sin(u * 11 + number * 2.1 + v * 4) * Math.sin(v * 9 + number);

        return {
            x:
                area.x +
                u * area.width +
                Math.sin(v * 5 + number * 1.7) * size * 0.03,
            y:
                area.y +
                v * area.height * (isUp ? 1 : 0.8) +
                (u - 0.5) * tilt +
                crease * size * 0.012,
            z: crease * size * 0.07,
        };
    };
    const grips = [place(0, 0.14), place(1, 0.14)];

    return {
        stretch: isUp ? 1.05 : 0.94,
        held: { place, grips },
        pose: {
            ...scrubbing(isUp, isLeft),
            front: pawsAt(grips, layout),
        },
    };
}

function finishingShot(
    time: number,
    number: number,
    { width }: Scene,
    layout: Layout,
): Shot {
    const { x, ground, size, sheet } = layout;
    const shot: Shot = {
        pose: standing,
        x,
        stretch: 1,
        isFacingRight: false,
        tub: { x, lift: 0 },
        held: null,
    };

    if (time < snapsAt) {
        // Every other drawing gives it one more turn.
        const turns = between(time, wringsAt, pausesAt);
        const isPausing = time >= pausesAt;
        const side = number % 2 === 0 ? 1 : -1;
        const twist = isPausing ? 3 : turns * 11 + side * 0.9;
        const rolled = ease(between(time, 0, wringsAt));
        const middle = {
            x,
            y: ground - size * (isPausing ? 0.82 : 0.6),
        };
        const from = scrub(0, layout).held!.place;
        const length = Math.max(sheet.width, size * 0.46) * (1 - turns * 0.12);
        const place: Place = (u, v) => {
            const end = Math.abs(u - 0.5) * 2;
            const radius = size * (0.055 + 0.07 * end ** 2.5);
            const angle = v * Math.PI * 2 + twist * (u - 0.5) * 2;
            const ridges = 1 + 0.25 * Math.sin(angle * 3 + u * 8);
            const start = from(u, v);

            return {
                x: mix(start.x, middle.x + (u - 0.5) * length, rolled),
                y: mix(
                    start.y,
                    middle.y - Math.cos(angle) * radius * ridges,
                    rolled,
                ),
                z: mix(start.z, Math.sin(angle) * radius * ridges, rolled),
            };
        };
        const grips = [
            at(x - length * 0.44, middle.y + side * turns * size * 0.035),
            at(x + length * 0.44, middle.y - side * turns * size * 0.035),
        ];

        return {
            ...shot,
            stretch: isPausing ? 1.1 : 1 - turns * 0.05 + side * 0.02,
            held: { place, grips },
            pose: {
                ...(isPausing ? standing : straining),
                headRoll: isPausing ? 0 : side * 0.14,
                front: pawsAt(grips, layout),
                lid: isPausing ? 0 : straining.lid,
            },
        };
    }

    if (time < returnsAt) {
        const area = cracked(layout);
        const since = time - snapsAt;
        const place: Place = (u, v) => ({
            ...flat(area)(u, v),
            z:
                Math.sin(v * 9 - since * 40) *
                Math.exp(-since * 9) *
                size *
                0.09,
        });
        const grips = gripsOf(area, 0.3);

        return {
            ...shot,
            stretch: since < freezeLasts ? 0.86 : 1.03,
            held: { place, grips },
            pose: {
                ...standing,
                head: at(0, 0.86, 0),
                front: pawsAt(grips, layout),
                lid: since < freezeLasts ? 1 : 0,
                ears: 0.5,
            },
        };
    }

    if (time < liftsTubAt) {
        const isGiving = time < standsAt;

        return {
            ...shot,
            pose: isGiving
                ? {
                      ...standing,
                      front: [at(-0.4, 0.86, 0.1), at(0.4, 0.86, 0.1)],
                      lid: 0,
                  }
                : {
                      ...proud,
                      front: [
                          proud.front[0],
                          at(number % 4 < 2 ? 0.19 : 0.08, 0.98, 0.2),
                      ],
                  },
        };
    }

    const stride = time * 3.2;
    const now = mix(
        x,
        width + size * 0.95,
        between(time, leavesAt, goneAt) ** 1.3,
    );

    return {
        ...shot,
        x: now,
        pose: carrying(stride),
        isFacingRight: true,
        tub: {
            x: now,
            lift:
                size *
                (1.03 * easeOut(between(time, liftsTubAt - 0.08, leavesAt)) +
                    Math.abs(Math.sin(stride * Math.PI * 2)) * 0.04),
        },
    };
}
