import { drawBar } from '../bar';
import { between, ease, easeOut, random } from '../easing';
import { addPaper } from '../figure/addPaper';
import animal from '../figure/animal.glsl?raw';
import { drawShadow } from '../figure/drawShadow';
import { FigurePainter, placeFigure } from '../figure/FigurePainter';
import fragment from '../figure/paper.frag.glsl?raw';
import { setAnimal } from '../figure/setAnimal';
import type { PhotoProgram } from '../PhotoProgram';
import { aimCamera, createMeshProgram } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import pigeon from './pigeon.glsl?raw';
import { planFlock } from './planFlock';
import type { Pigeon } from './planFlock';
import { poses } from './poses';
import type { PoseName } from './poses';

/** Drawings of the flock per second. */
const rate = 11;

/** Moments of the first phase, in seconds. */
const flightLasts = 0.55;
const firstBiteAt = 1.35;

/** Moments of the last phase, in seconds. */
const noticesAt = 0.12;
const lastOneNoticesAt = 0.72;
const tiltsAt = 1.05;
const blinksAt = 1.3;
const scattersAt = 1.5;
const swapsAt = 1.78;
const emptyAt = 2.3;
const lonelyLeavesAt = 3.05;

/** This one is too busy to notice the viewer with the others. */
const busyOne = 5;
/** This one does not notice that the others are gone. */
const lonelyOne = 0;

/** Small birds that never stop do not need every pixel. */
const sharpness = 0.75;

type Drawing = { pose: PoseName; tint: number };

type Bird = Drawing & {
    x: number;
    y: number;
    size: number;
    isFacingRight: boolean;
    isOnGround: boolean;
};

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * One pigeon pecks at the photo, then a whole flock fights over it. They all
 * freeze when they notice the viewer, and leave the new photo in a cloud of wings.
 */
export class FlockEffect implements ConversionEffect {
    readonly durations = { destroy: 4.2, hold: 1, rebuild: 3.8 };

    private readonly program = createMeshProgram(fragment);
    private readonly painter: FigurePainter<Drawing>;
    /** Every pose is drawn once and used by the whole flock. */
    private readonly pictures = new Map<string, ImageBitmap>();
    /** The whole flock, drawn again only when it moves. */
    private readonly layer = document.createElement('canvas');
    private layerKey = '';
    private clock = 0;
    private hasResult = false;

    constructor() {
        const setPose = setAnimal({ hips: 0.14, chest: 0.17, tail: 0.05 });

        this.painter = new FigurePainter(
            [animal, pigeon].join('\n'),
            (program: PhotoProgram, { pose, tint }: Drawing) => {
                setPose(program, poses[pose]);
                program.setUniform('uTint', tint);
            },
        );
    }

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect, width, height }: Scene, seconds: number) {
        this.clock += seconds;
        this.prepareNext(sizeOf({ width, height }));

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, rect, width, height, phase, elapsed } = scene;
        const isEnding = phase === 'rebuild';
        const size = sizeOf({ width, height });
        const flock = planFlock(scene, size);
        const time = isEnding ? elapsed : this.clock;
        const step = Math.floor(time * rate + 0.001);

        drawBar(context, rect);
        this.drawPhoto(scene, flock);

        const key = [isEnding, step, width, height].join();

        if (key !== this.layerKey) {
            const birds = isEnding
                ? leavingBirds(step / rate, step, flock, scene, size)
                : eatingBirds(step / rate, step, flock, scene, size);

            this.layerKey = key;
            this.drawLayer(scene, birds, size);
        }

        context.drawImage(this.layer, 0, 0, width, height);
        this.drawFeathers(scene, size);
    }

    dispose() {
        this.program.dispose();
        this.painter.dispose();

        for (const picture of this.pictures.values()) {
            picture.close();
        }
    }

    private drawLayer(
        { width, height, rect }: Scene,
        birds: Bird[],
        size: number,
    ) {
        const { layer } = this;
        const context = layer.getContext('2d');
        const ratio = Math.min(devicePixelRatio, 2);
        const ground = rect.y + rect.height + 1;

        if (!context) {
            return;
        }

        // A new size also clears the canvas.
        layer.width = Math.round(width * ratio);
        layer.height = Math.round(height * ratio);
        context.scale(ratio, ratio);

        // The ones that stand further away go first.
        for (const bird of birds.toSorted(
            (a, b) => Number(a.isOnGround) - Number(b.isOnGround) || a.y - b.y,
        )) {
            if (bird.isOnGround) {
                drawShadow(context, {
                    x: bird.x,
                    y: ground,
                    size: bird.size * 0.7,
                    lift: Math.max(ground - bird.y, 0),
                });
            }

            placeFigure(context, this.pictureOf(bird, size), bird);
        }
    }

    /** One picture per frame, so that no frame has to draw many of them. */
    private prepareNext(size: number) {
        for (const pose of Object.keys(poses) as PoseName[]) {
            for (const tint of [0, 1, 2]) {
                if (!this.pictures.has(keyOf({ pose, tint }, size))) {
                    this.pictureOf({ pose, tint }, size);

                    return;
                }
            }
        }
    }

    private pictureOf({ pose, tint }: Drawing, size: number) {
        const key = keyOf({ pose, tint }, size);
        let picture = this.pictures.get(key);

        if (!picture) {
            picture = this.painter.picture({ pose, tint }, size * sharpness);
            this.pictures.set(key, picture);
        }

        return picture;
    }

    private drawPhoto(scene: Scene, flock: Pigeon[]) {
        const { context, width, height, rect, phase, elapsed } = scene;
        const { program } = this;
        const isNew = phase === 'rebuild' && elapsed >= swapsAt;
        const since = isNew ? elapsed - swapsAt : 0;
        // The new one jumps a little, as if somebody has just put it down.
        const squash = Math.exp(-since * 7) * Math.sin(since * 24) * 0.05;
        const vertices: number[] = [];
        const bites = isNew
            ? []
            : flock
                  .map(({ bite, landsAt }, index) => ({
                      ...bite,
                      radius: bite.radius * this.eatenBy(index, landsAt),
                  }))
                  .filter(({ radius }) => radius > 0);

        aimCamera(program, scene, Math.max(rect.width, rect.height) * 2.4);
        program.setUniform('uConverted', isNew ? 1 : 0);
        program.setUniform('uLoose', 0);
        program.setUniform('uSheet', rect.width, rect.height);
        program.setUniform('uBiteCount', bites.length);

        for (const [index, { x, y, radius }] of bites.entries()) {
            program.setUniform(`uBites[${index}]`, x, y, radius);
        }

        addPaper(
            vertices,
            (u, v) => ({
                x: (u - 0.5) * rect.width * (1 + squash * 0.4),
                y: rect.height / 2 - (1 - v) * rect.height * (1 - squash),
                z: 0,
            }),
            { cells: 1 },
        );
        program.drawTriangles(vertices);
        context.drawImage(program.canvas, 0, 0, width, height);
    }

    /** Holes grow with every peck. */
    private eatenBy(index: number, landsAt: number): number {
        const since = this.clock - (index === 0 ? firstBiteAt : landsAt + 0.15);

        if (since < 0) {
            return 0;
        }

        return Math.min(0.4 + Math.floor(since * 3.3) * 0.13, 1);
    }

    /** Feathers from the fight; the last one falls slowly on its own. */
    private drawFeathers(
        { context, width, height, rect, phase, elapsed }: Scene,
        size: number,
    ) {
        const isEnding = phase === 'rebuild';
        const middle = {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
        };

        for (let feather = 0; feather < 22; feather++) {
            const lasts = 1.1 + random(feather) * 0.5;
            const burst = elapsed - scattersAt - random(feather + 0.7) * 0.35;
            const fight = this.clock - 2.5 - random(feather + 0.2) * 1.4;
            const isBurst = isEnding && burst > 0;
            const since = isBurst ? burst : fight % (lasts + 0.6);

            if (
                since < 0 ||
                since > lasts ||
                (isEnding && !isBurst) ||
                (!isEnding && feather % 3 !== 0)
            ) {
                continue;
            }

            const angle = random(feather + 0.4) * Math.PI * 2;
            const throws =
                easeOut(between(since, 0, 0.5)) * (isBurst ? 0.9 : 0.5);

            drawFeather(context, {
                x:
                    middle.x +
                    Math.cos(angle) * throws * width * 0.4 +
                    Math.sin(since * 7 + feather) * size * 0.08,
                y: Math.min(
                    middle.y +
                        Math.sin(angle) * throws * height * 0.3 +
                        since ** 2 * height * 0.2,
                    rect.y + rect.height,
                ),
                length: size * (0.13 + random(feather + 0.9) * 0.08),
                angle: Math.sin(since * 6 + feather) * 0.9 + feather,
                strength: 1 - between(since, lasts * 0.7, lasts),
            });
        }
    }
}

function sizeOf({ width, height }: { width: number; height: number }) {
    return Math.min(height * 0.32, width * 0.27);
}

const keyOf = ({ pose, tint }: Drawing, size: number) =>
    [pose, tint, Math.round(size)].join();

function flap(step: number, index: number): PoseName {
    return (step + index) % 2 === 0 ? 'flyingUp' : 'flyingDown';
}

/** Where a pigeon comes from and flies away to. */
function farAway(index: number, { width, height }: Scene, size: number) {
    const side = random(index + 0.3) < 0.5 ? -1 : 1;

    return {
        x: width / 2 + side * (width / 2 + size),
        y: height * (0.05 + random(index + 0.6) * 0.4),
    };
}

function eatingBirds(
    time: number,
    step: number,
    flock: Pigeon[],
    scene: Scene,
    size: number,
): Bird[] {
    return flock.flatMap((pigeon, index) => {
        const { x, y, tint, isFacingRight, isFlying, landsAt } = pigeon;
        const bird = { x, y, size, tint, isFacingRight, isOnGround: !isFlying };
        const flight = between(time, landsAt - flightLasts, landsAt);

        if (flight === 0) {
            return [];
        }

        if (flight < 1) {
            const from = farAway(index, scene, size);

            return {
                ...bird,
                x: mix(from.x, x, easeOut(flight)),
                y: mix(from.y, y, ease(flight)),
                isFacingRight: from.x < x,
                isOnGround: false,
                pose: flap(step, index),
            };
        }

        if (isFlying) {
            // It bumps into the photo again and again.
            const bump = (step + index) % 4 === 0 ? 0.14 : 0;

            return {
                ...bird,
                x: x + (isFacingRight ? 1 : -1) * bump * size,
                y: y + ((step + index) % 2 === 0 ? 0.05 : -0.03) * size,
                pose: flap(step, index),
            };
        }

        if (index === 0 && time < flock[1]!.landsAt - 0.2) {
            return { ...bird, pose: aloneOn(time, step) };
        }

        const beat = Math.floor((step + index * 3) / 6);
        const isFighting = random(beat * 5 + index) > 0.68;

        if (isFighting) {
            const part = ((step + index * 3) % 6) / 6;

            return {
                ...bird,
                x: x + (random(step + index) - 0.5) * size * 0.2,
                y: y - Math.sin(part * Math.PI) * size * 0.45,
                pose: flap(step, index),
            };
        }

        return {
            ...bird,
            pose: (step + index) % 3 === 0 ? 'bobbing' : 'pecking',
            x:
                x +
                ((step + index) % 3 === 0
                    ? 0
                    : (isFacingRight ? 1 : -1) * size * 0.05),
        };
    });
}

/** A careful look at the photo, one peck, a look around, and more pecks. */
function aloneOn(time: number, step: number): PoseName {
    if (time < firstBiteAt) {
        return step % 4 < 2 ? 'standing' : 'bobbing';
    }

    if (time < firstBiteAt + 0.12) {
        return 'pecking';
    }

    if (time < firstBiteAt + 0.32) {
        return 'staring';
    }

    return step % 2 === 0 ? 'pecking' : 'bobbing';
}

function leavingBirds(
    time: number,
    step: number,
    flock: Pigeon[],
    scene: Scene,
    size: number,
): Bird[] {
    if (time < scattersAt) {
        return flock.map(({ x, y, tint, isFacingRight, isFlying }, index) => ({
            x,
            y,
            size,
            tint,
            isFacingRight,
            isOnGround: !isFlying,
            pose: stareOf(time, step, index, isFlying),
        }));
    }

    const { rect, width } = scene;
    const middle = {
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
    };
    // Twice as many as there were: nobody counts pigeons in a panic.
    const cloud = [...flock, ...flock].flatMap(
        ({ x, y, tint }, index): Bird[] => {
            const gathers = easeOut(between(time, scattersAt, swapsAt - 0.05));
            const leaves = between(time, swapsAt, emptyAt) ** 1.4;
            const to = farAway(index, scene, size * 2);

            if (leaves === 1 || index === lonelyOne) {
                return [];
            }

            const over = {
                x:
                    middle.x +
                    (random(index * 3 + step) - 0.5) *
                        Math.min(rect.width * 1.05, width * 0.9),
                y:
                    middle.y +
                    (random(index * 5 + step) - 0.5) * rect.height * 0.95 +
                    size * 0.45,
            };

            return [
                {
                    x: mix(mix(x, over.x, gathers), to.x, leaves),
                    y: mix(mix(y, over.y, gathers), to.y, leaves),
                    size: size * (1 + gathers * 0.7),
                    tint,
                    isFacingRight:
                        leaves > 0 ? to.x > middle.x : index % 2 === 0,
                    isOnGround: false,
                    pose: flap(step, index),
                },
            ];
        },
    );

    return [
        ...cloud,
        ...lonelyBird(time, step, flock[lonelyOne]!, scene, size),
    ];
}

function stareOf(
    time: number,
    step: number,
    index: number,
    isFlying: boolean,
): PoseName {
    const noticed = index === busyOne ? lastOneNoticesAt : noticesAt;

    if (isFlying) {
        return time < noticed
            ? flap(step, index)
            : (step + index) % 2 === 0
              ? 'hoveringUp'
              : 'hoveringDown';
    }

    if (time < noticed) {
        return (step + index) % 2 === 0 ? 'pecking' : 'bobbing';
    }

    if (time < tiltsAt) {
        return 'staring';
    }

    return time > blinksAt && time < blinksAt + 0.12 ? 'blinking' : 'tilting';
}

/** Goes on pecking at nothing, looks around, looks at us, and flies away. */
function lonelyBird(
    time: number,
    step: number,
    { x, y, tint, isFacingRight }: Pigeon,
    scene: Scene,
    size: number,
): Bird[] {
    const bird = { x, y, size, tint, isFacingRight, isOnGround: true };

    if (time < 2.45) {
        return [{ ...bird, pose: step % 2 === 0 ? 'pecking' : 'bobbing' }];
    }

    if (time < 2.65) {
        return [{ ...bird, isFacingRight: !isFacingRight, pose: 'standing' }];
    }

    if (time < lonelyLeavesAt) {
        return [{ ...bird, pose: 'staring' }];
    }

    const flight = between(time, lonelyLeavesAt, lonelyLeavesAt + 0.5);

    if (flight === 1) {
        return [];
    }

    return [
        {
            ...bird,
            x: mix(x, scene.width + size, flight ** 1.3),
            y: mix(y, -size * 0.3, flight),
            isFacingRight: true,
            isOnGround: false,
            pose: flap(step, 0),
        },
    ];
}

function drawFeather(
    context: CanvasRenderingContext2D,
    {
        x,
        y,
        length,
        angle,
        strength,
    }: {
        x: number;
        y: number;
        length: number;
        angle: number;
        strength: number;
    },
) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.globalAlpha = strength;
    context.fillStyle = 'rgb(196 204 222)';
    context.strokeStyle = 'rgb(28 25 41)';
    context.lineWidth = Math.max(length * 0.05, 1);
    context.beginPath();
    context.moveTo(-length / 2, 0);
    context.quadraticCurveTo(0, -length * 0.36, length / 2, 0);
    context.quadraticCurveTo(0, length * 0.24, -length / 2, 0);
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(-length * 0.7, 0);
    context.lineTo(length * 0.3, 0);
    context.stroke();
    context.restore();
}
