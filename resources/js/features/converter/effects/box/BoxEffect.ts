import { drawBar } from '../bar';
import { between, ease, easeOut, random } from '../easing';
import { addPaper } from '../figure/addPaper';
import animal from '../figure/animal.glsl?raw';
import { drawShadow } from '../figure/drawShadow';
import { FigurePainter } from '../figure/FigurePainter';
import { flyingPhoto } from '../figure/flyingPhoto';
import fragment from '../figure/paper.frag.glsl?raw';
import { setAnimal } from '../figure/setAnimal';
import type { AnimalPose } from '../figure/setAnimal';
import { aimCamera, createMeshProgram } from '../solids';
import type { ConversionEffect, Rect, Scene } from '../types';
import type { Vector } from '../vector';
import { buildBox } from './buildBox';
import type { Box } from './buildBox';
import cat from './cat.glsl?raw';
import { crouching, leaping, settled, sitting, stuck, walking } from './poses';

/** Drawings per second: fewer while the cat fights with the box. */
const calmRate = 12;
const wildRate = 9;

/** Moments of the first phase, in seconds. */
const foldedAt = 0.7;
const arrivedAt = 1.35;
const crouchesAt = 2;
const leapsAt = 2.35;
const divesAt = 2.6;
const stuckAt = 2.8;

/** Moments of the last phase, in seconds. */
const slipsInAt = 0.3;
const peeksAt = 0.62;
const creaksAt = 1.35;
const burstsAt = 1.8;
/** Everything stands still for a moment when the box bursts. */
const freezeLasts = 0.09;
const landsAt = 2.75;
const leavesAt = 3.15;
const goneAt = 4;

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** Sizes of the scene in CSS pixels. */
type Layout = {
    ground: number;
    /** Height of the cat. */
    size: number;
    x: number;
    box: { width: number; height: number; depth: number };
};

/** One drawing of the cat. */
type Shot = {
    pose: AnimalPose;
    x: number;
    /** Above the ground. */
    lift: number;
    stretch: number;
    isFacingRight: boolean;
    place: 'outside' | 'inside' | 'nowhere';
};

/**
 * The photo folds into a cardboard box that is too small for a fat cat. The
 * cat gets in anyway, until the box bursts and its front lands as the new photo.
 */
export class BoxEffect implements ConversionEffect {
    readonly durations = { destroy: 4.3, hold: 1, rebuild: 4.2 };

    private readonly program = createMeshProgram(fragment);
    private readonly painter = new FigurePainter(
        [animal, cat].join('\n'),
        setAnimal({ hips: 0.3, chest: 0.21, tail: 0.05 }),
    );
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
        const { ground, size, box } = layout;
        const isEnding = phase === 'rebuild';
        const sinceBurst = isEnding
            ? Math.max(elapsed - burstsAt - freezeLasts, 0)
            : 0;
        const hasBurst = isEnding && elapsed >= burstsAt;
        const { shot, number, isWild } = this.currentShot(scene, layout);
        const shape = shapeOf(
            isEnding ? elapsed : this.clock,
            number,
            scene,
            layout,
        );
        const shake = isWild
            ? {
                  x: (random(number) - 0.5) * size * 0.025,
                  y: (random(number + 0.5) - 0.5) * size * 0.015,
              }
            : { x: 0, y: 0 };

        drawBar(context, rect);

        if (hasBurst) {
            this.drawBurst(scene, layout, shape, sinceBurst);
        } else {
            context.save();
            context.translate(shake.x, shake.y);
            this.drawBox(scene, layout, shape, false);

            if (shot.place === 'inside') {
                context.beginPath();
                context.rect(
                    layout.x - size,
                    0,
                    size * 2,
                    ground - box.height * 0.45,
                );
                context.save();
                context.clip();
                this.drawCat(context, layout, shot);
                context.restore();
            }

            this.drawBox(scene, layout, shape, true);
            context.restore();
        }

        if (shot.place === 'outside') {
            drawShadow(context, {
                x: shot.x,
                y: ground,
                size,
                lift: shot.lift,
            });
            this.drawCat(context, layout, shot);
        }

        if (hasBurst) {
            this.drawPuff(scene, layout, elapsed - burstsAt);
        }
    }

    dispose() {
        this.program.dispose();
        this.painter.dispose();
    }

    private drawCat(
        context: CanvasRenderingContext2D,
        { ground, size }: Layout,
        { pose, x, lift, stretch, isFacingRight }: Shot,
    ) {
        this.painter.draw(context, pose, {
            x,
            y: ground - lift,
            size,
            stretch,
            isFacingRight,
        });
    }

    private currentShot(scene: Scene, layout: Layout) {
        const { phase, elapsed, width, height } = scene;
        const isEnding = phase === 'rebuild';
        const time = isEnding ? elapsed : this.clock;
        const isWild = isEnding
            ? time < slipsInAt || (time > creaksAt && time < burstsAt)
            : time >= stuckAt;
        const rate = isWild ? wildRate : calmRate;
        const number = Math.floor(time * rate + 0.001);
        const key = [isEnding, isWild, number, width, height].join();

        if (!this.shot || key !== this.shotKey) {
            this.shotKey = key;
            this.shot = isEnding
                ? endingShot(number / rate, number, scene, layout)
                : enteringShot(number / rate, number, scene, layout);
        }

        return { shot: this.shot, number, isWild };
    }

    private drawBox(
        scene: Scene,
        layout: Layout,
        shape: Box,
        isInFront: boolean,
    ) {
        const vertices: number[] = [];

        for (const { name, place, ...panel } of buildBox(shape)) {
            // Before it folds, all that is there is the photo.
            if (
                panel.isInFront !== isInFront ||
                (shape.folded === 0 && name !== 'front')
            ) {
                continue;
            }

            addPaper(vertices, this.onStage(scene, layout, shape, place), {
                cells: name === 'front' ? 26 : 8,
                material: name === 'front' ? 0 : 1,
            });
        }

        this.render(scene, vertices, { converted: 0, looseness: shape.folded });
    }

    /** The cardboard flies away, and the front turns into the new photo. */
    private drawBurst(scene: Scene, layout: Layout, shape: Box, since: number) {
        const { elapsed } = scene;
        const { ground, x, box } = layout;
        const flight = between(elapsed, burstsAt + freezeLasts, landsAt);
        const vertices: number[] = [];

        if (since < 0.9) {
            for (const { name, place } of buildBox({
                ...shape,
                burst: since,
            })) {
                if (name !== 'front') {
                    addPaper(
                        vertices,
                        this.onStage(scene, layout, shape, place),
                        { cells: 4, material: 1 },
                    );
                }
            }

            this.render(scene, vertices, { converted: 0, looseness: 1 });
        }

        const front: number[] = [];
        const from: Rect = {
            x: x - box.width / 2,
            y: ground - box.height * 1.15,
            width: box.width,
            height: box.height,
        };

        addPaper(
            front,
            this.fromMiddle(
                scene,
                flyingPhoto(scene, from, flight, elapsed - landsAt),
            ),
        );
        this.render(scene, front, {
            converted: flight > 0.45 ? 1 : 0,
            looseness: 1 - between(elapsed, landsAt, landsAt + 0.3),
        });
    }

    private render(
        scene: Scene,
        vertices: number[],
        { converted, looseness }: { converted: number; looseness: number },
    ) {
        const { context, width, height } = scene;
        const { program } = this;

        aimCamera(program, scene, cameraOf(scene));
        program.setUniform('uConverted', converted);
        program.setUniform('uLoose', looseness);
        program.drawTriangles(vertices);
        context.drawImage(program.canvas, 0, 0, width, height);
    }

    /** From the box to the stage; at first it still is where the photo stood. */
    private onStage(
        scene: Scene,
        { x, ground }: Layout,
        { folded }: Box,
        place: (u: number, v: number) => Vector,
    ) {
        const { rect } = scene;
        const middle = mix(rect.x + rect.width / 2, x, folded);

        return this.fromMiddle(scene, (u, v) => {
            const point = place(u, v);

            return {
                x: middle + point.x,
                y: ground - 1 + point.y,
                z: point.z,
            };
        });
    }

    private fromMiddle(
        { rect }: Scene,
        place: (u: number, v: number) => Vector,
    ) {
        return (u: number, v: number) => {
            const { x, y, z } = place(u, v);

            return {
                x: x - rect.x - rect.width / 2,
                y: y - rect.y - rect.height / 2,
                z,
            };
        };
    }

    /** Round clouds of dust that shrink as they fly apart. */
    private drawPuff(
        { context }: Scene,
        { x, ground, size, box }: Layout,
        since: number,
    ) {
        const time = Math.floor(since * calmRate) / calmRate;

        if (time > 0.6) {
            return;
        }

        context.save();
        context.fillStyle = 'rgb(255 250 238)';
        context.strokeStyle = 'rgb(26 23 43)';
        context.lineWidth = size * 0.012;

        for (let cloud = 0; cloud < 14; cloud++) {
            const angle = (cloud / 14) * Math.PI * 2 + random(cloud);
            const reach = size * (0.25 + easeOut(time / 0.6) * 0.6);
            const radius =
                size * (0.07 + random(cloud + 0.3) * 0.09) * (1 - time / 0.6);

            context.beginPath();
            context.arc(
                x + Math.cos(angle) * reach,
                Math.min(
                    ground - box.height * 0.6 + Math.sin(angle) * reach * 0.8,
                    ground - radius,
                ),
                radius,
                0,
                Math.PI * 2,
            );
            context.fill();
            context.stroke();
        }

        context.restore();
    }
}

const cameraOf = ({ rect }: Scene) => Math.max(rect.width, rect.height) * 2.4;

function layOut({ width, height, rect }: Scene): Layout {
    const ground = rect.y + rect.height + 1;
    const size = Math.min(height * 0.6, width * 0.42, ground * 0.66);
    const boxHeight = size * 0.46;
    const aspect = Math.min(Math.max(rect.width / rect.height, 1.25), 1.7);

    return {
        ground,
        size,
        x: width * 0.37,
        box: {
            width: boxHeight * aspect,
            height: boxHeight,
            depth: size * 0.56,
        },
    };
}

/** What the box looks like; it moves in the same few frames as the cat. */
function shapeOf(
    time: number,
    number: number,
    { phase, rect }: Scene,
    { box, size }: Layout,
): Box {
    const isEnding = phase === 'rebuild';
    const shape: Box = {
        ...box,
        folded: 1,
        flaps: 0.9,
        bulge: 0,
        push: { u: 0.5, v: 0.5, force: 0 },
        burst: 0,
    };
    // A paw or the head pokes the cardboard from the inside.
    const push = {
        u: 0.2 + random(number) * 0.6,
        v: 0.3 + random(number + 0.4) * 0.4,
        force: size * 0.13,
    };

    if (!isEnding) {
        if (time < stuckAt) {
            const folded = ease(between(time, 0.1, foldedAt));

            return {
                ...shape,
                width: mix(rect.width, box.width, folded),
                height: mix(rect.height, box.height, folded),
                folded,
            };
        }

        return {
            ...shape,
            flaps: 1.1 + (number % 2) * 0.35,
            bulge: size * (0.05 + (number % 2) * 0.035),
            push,
        };
    }

    if (time < slipsInAt) {
        return { ...shape, flaps: 1.5, bulge: size * 0.12, push };
    }

    if (time < creaksAt) {
        const settles = Math.exp(-(time - slipsInAt) * 7);

        return {
            ...shape,
            flaps: 1.2,
            bulge: size * (0.09 + 0.06 * settles * Math.cos(time * 30)),
        };
    }

    const strain = between(time, creaksAt, burstsAt);

    return {
        ...shape,
        flaps: 1.2 + strain * 0.5,
        bulge: size * (0.1 + strain * 0.16 + (number % 2) * 0.03),
        push: { ...push, force: size * 0.08 * strain },
    };
}

const outside = {
    lift: 0,
    stretch: 1,
    isFacingRight: false,
    place: 'outside' as const,
};

function enteringShot(
    time: number,
    number: number,
    { width }: Scene,
    { x, size, box }: Layout,
): Shot {
    const waitsAt = Math.min(
        x + box.width / 2 + size * 0.62,
        width - size * 0.36,
    );

    if (time < arrivedAt) {
        return {
            ...outside,
            pose: walking(time * 2.6),
            x: mix(
                width + size * 0.8,
                waitsAt,
                between(time, foldedAt - 0.25, arrivedAt),
            ),
        };
    }

    if (time < crouchesAt) {
        // A look at the box, a look at the viewer, and it is decided.
        const isLookingAtUs = time > arrivedAt + 0.28;

        return {
            ...outside,
            x: waitsAt,
            pose: {
                ...sitting,
                headYaw: isLookingAtUs ? 0 : -0.75,
                headPitch: isLookingAtUs ? 0 : -0.2,
                lookX: isLookingAtUs ? 0 : -0.5,
                lookY: isLookingAtUs ? 0 : -0.4,
                lid: isLookingAtUs ? 0.42 : 0.1,
                tail: [
                    sitting.tail[0],
                    sitting.tail[1],
                    { ...sitting.tail[2], y: number % 4 < 2 ? 0.12 : 0.26 },
                ],
            },
        };
    }

    if (time < leapsAt) {
        return {
            ...outside,
            x: waitsAt,
            pose: crouching(number % 2 === 0 ? 1 : -1),
        };
    }

    if (time < divesAt) {
        const leap = between(time, leapsAt, stuckAt);

        return {
            ...outside,
            x: mix(waitsAt, x, leap),
            lift: Math.sin(leap * Math.PI * 0.75) * size * 0.72,
            stretch: 1.08,
            pose: leaping,
        };
    }

    if (time < stuckAt) {
        return {
            ...outside,
            place: 'inside',
            x,
            lift: box.height * 1.35,
            stretch: 1.2,
            pose: stuck(0, 0),
        };
    }

    return strugglingShot(number, { x, size, box });
}

/** Two pushes down and one that throws it back up. */
function strugglingShot(
    number: number,
    { x, size, box }: Pick<Layout, 'x' | 'size' | 'box'>,
): Shot {
    const side = number % 2 === 0 ? 1 : -1;
    const slips = number % 6 === 5;

    return {
        ...outside,
        place: 'inside',
        x: x + side * size * 0.02,
        lift:
            box.height * 0.86 +
            (slips ? size * 0.13 : (number % 3) * -size * 0.02),
        stretch: slips ? 1.12 : 1 + side * 0.07,
        pose: stuck(side, side * (0.6 + random(number) * 0.7)),
    };
}

function endingShot(
    time: number,
    number: number,
    scene: Scene,
    layout: Layout,
): Shot {
    const { x, size, box } = layout;

    if (time < slipsInAt) {
        const slip = between(time, 0, slipsInAt);

        return {
            ...outside,
            place: 'inside',
            x,
            lift: box.height * 0.86 - slip * size * 1.05,
            stretch: 1 - slip * 0.12,
            pose: stuck(number % 2 === 0 ? 1 : -1, slip),
        };
    }

    if (time < peeksAt) {
        return { ...outside, place: 'nowhere', x, pose: settled };
    }

    if (time < burstsAt) {
        const isCreaking = time > creaksAt;
        const rise = easeOut(between(time, peeksAt - 0.08, peeksAt + 0.2));
        const isBlinking = time > 1.02 && time < 1.2;
        const lid = isBlinking ? 1 : 0.42;

        return {
            ...outside,
            place: 'inside',
            x,
            lift: box.height * 1.02 - (1 - rise) * size * 0.5,
            stretch: rise < 1 ? 1.1 : 1,
            pose: isCreaking
                ? {
                      ...settled,
                      lid: 0,
                      pupil: 0.55,
                      lookX: number % 2 === 0 ? -0.7 : 0.7,
                      lookY: -0.6,
                      ears: 0.6,
                  }
                : { ...settled, lid },
        };
    }

    if (time < leavesAt) {
        const sinceBurst = time - burstsAt;
        const drop = between(sinceBurst, freezeLasts, 0.3);
        const isShocked = sinceBurst < 0.55;

        return {
            ...outside,
            x,
            lift: (1 - drop ** 2) * size * 0.42,
            stretch: drop < 1 ? 1.14 : sinceBurst < 0.42 ? 0.84 : 1,
            pose: {
                ...sitting,
                lid: isShocked ? 0 : 0.5,
                pupil: isShocked ? 0.4 : 1,
                ears: isShocked ? 1 : 0.5,
                headRoll: isShocked ? 0 : 0.08,
            },
        };
    }

    return {
        ...outside,
        pose: { ...walking(time * 2.8), lid: 0.55, ears: 0.6 },
        x: mix(
            x,
            scene.width + size * 0.9,
            between(time, leavesAt, goneAt) ** 1.2,
        ),
        isFacingRight: true,
    };
}
