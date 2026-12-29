import { barHeight, drawBar } from '../bar';
import { between, clamp, ease, easeOut, easeOutBack } from '../easing';
import type { Point } from '../glass/shatter';
import type { ConversionEffect, Rect, Scene } from '../types';
import { drawCat, drawPeekingCat } from './drawCat';
import type { CatPose } from './drawCat';

type Pose = { x: number; y: number; angle: number };

/** Moments of the first phase, in seconds. */
const arrivesAt = 0.35;
const pushes = [1.65, 2.45, 3.25];
const pushLasts = 0.28;
const tipsAt = 3.42;
const letsGoAt = tipsAt + 0.3;

/** How far each push has moved the photo, in shares of the way to the edge. */
const pushed = [0, 0.3, 0.55, 1];

const clampTo = (value: number, least: number, most: number) =>
    Math.min(Math.max(value, least), most);

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * A cat pushes the photo off a shelf, looking the visitor in the eyes, waits
 * without remorse and brings back the converted one.
 */
export class CatEffect implements ConversionEffect {
    readonly durations = { destroy: 4.7, hold: 0.8, rebuild: 3 };

    private clock = 0;
    private waited = 0;

    start() {}

    update({ phase }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase === 'hold') {
            this.waited += seconds;
        }
    }

    draw(scene: Scene) {
        if (scene.phase === 'rebuild') {
            this.drawReturning(scene);
        } else {
            this.drawPushing(scene);
        }
    }

    dispose() {}

    private drawPushing(scene: Scene) {
        const { context, rect, photo, phase } = scene;
        const seconds =
            phase === 'destroy' ? scene.elapsed : this.durations.destroy;
        const { shelf, small, catHeight, catX } = layOut(scene);
        const settled = ease(between(seconds, 0, 0.75));
        const board = mixRects(rect, shelf, settled);
        const top = topOf(board);

        drawBar(context, board);

        const risen = easeOutBack(between(seconds, arrivesAt, 0.95));

        if (risen > 0) {
            context.save();

            if (risen < 0.99) {
                clipAbove(scene, top);
            }

            drawCat(
                context,
                { x: catX, y: top + (1 - risen) * catHeight * 1.05 },
                catHeight,
                this.poseWhilePushing(seconds, {
                    x:
                        (small.x + this.shift(seconds, scene) - catX) /
                        catHeight,
                    y: -Math.min(small.height / catHeight / 2, 0.33),
                }),
            );
            context.restore();
        }

        if (phase === 'hold') {
            return;
        }

        const size = mixRects(rect, small, settled);
        const pose = this.photoPose(seconds, scene, size);

        context.save();
        context.globalAlpha =
            1 - between(pose.y, scene.height * 0.92, scene.height + 20);
        context.translate(pose.x, pose.y);
        context.rotate(pose.angle);
        context.drawImage(
            photo,
            -size.width / 2,
            -size.height / 2,
            size.width,
            size.height,
        );
        context.restore();
    }

    /** How far the photo has been pushed, in pixels. */
    private shift(seconds: number, scene: Scene): number {
        const { shelf, small } = layOut(scene);
        const way = shelf.x + shelf.width + 16 - (small.x + small.width / 2);

        return pushes.reduce(
            (sum, start, index) =>
                sum +
                easeOut(between(seconds, start, start + pushLasts)) *
                    ((pushed[index + 1] ?? 0) - (pushed[index] ?? 0)) *
                    (way + 4),
            0,
        );
    }

    /** The middle of the photo: on the shelf, over its edge, or in the air. */
    private photoPose(seconds: number, scene: Scene, size: Rect): Pose {
        const { shelf } = layOut(scene);
        const x = size.x + size.width / 2 + this.shift(seconds, scene);
        const resting = { x, y: size.y + size.height / 2, angle: 0 };

        if (seconds < tipsAt) {
            const wobble = pushes.reduce((sum, start) => {
                const since = seconds - start - 0.08;

                return since > 0
                    ? sum + Math.sin(since * 26) * Math.exp(-since * 9) * 0.045
                    : sum;
            }, 0);

            return { ...resting, angle: wobble };
        }

        const edge = { x: shelf.x + shelf.width + 14, y: topOf(shelf) };
        const over = (time: number): Pose => {
            const angle = 9 * time ** 2;
            const arm = { x: x - edge.x, y: -size.height / 2 };

            return {
                x: edge.x + arm.x * Math.cos(angle) - arm.y * Math.sin(angle),
                y: edge.y + arm.x * Math.sin(angle) + arm.y * Math.cos(angle),
                angle,
            };
        };

        if (seconds < letsGoAt) {
            return over(seconds - tipsAt);
        }

        const hanging = letsGoAt - tipsAt;
        const last = over(hanging);
        const before = over(hanging - 0.01);
        const falling = seconds - letsGoAt;

        return {
            x: last.x + (last.x - before.x) * 14 * falling,
            y:
                last.y +
                (last.y - before.y) * 100 * falling +
                scene.height * 1.9 * falling ** 2,
            angle: last.angle + falling * 4.5,
        };
    }

    private poseWhilePushing(seconds: number, photoSide: Point): CatPose {
        const { clock, waited } = this;
        const pose: CatPose = {
            look: { x: 0, y: 0 },
            lids: 0.3,
            tilt: 0,
            reach: null,
            lick: 0,
            tail: easeOutBack(between(seconds, 0.95, 1.25)),
            clock,
        };

        if (seconds < 1.15) {
            const curious = ease(between(seconds, 0.8, 0.95));

            pose.look = { x: curious, y: curious * 0.2 };
            pose.lids = 0.1;

            return pose;
        }

        if (seconds < tipsAt + 0.1) {
            // The paw is out from just before the first push and follows the photo.
            const out = ease(between(seconds, 1.3, 1.6));
            const next = pushes.find((start) => seconds < start + pushLasts);
            const effort = next
                ? between(seconds, next - 0.1, next + 0.05) *
                  (1 - between(seconds, next + 0.15, next + pushLasts))
                : 0;
            const contact = photoSide.x - 0.055;

            pose.reach = {
                x: mix(0.12, contact - (1 - effort) * 0.05 * out, out),
                y: mix(-0.05, photoSide.y, out),
            };
            // It never looks at the photo while pushing it.
            pose.look = {
                x: 1 - ease(between(seconds, 1.15, 1.3)),
                y: 0,
            };
            pose.lids = 0.34 + effort * 0.12;
            pose.tilt = effort * 0.07;

            return pose;
        }

        if (seconds < this.durations.destroy) {
            const watching =
                ease(between(seconds, tipsAt + 0.1, tipsAt + 0.25)) *
                (1 - ease(between(seconds, 4.15, 4.3)));
            const back = 1 - ease(between(seconds, tipsAt + 0.1, 3.95));

            pose.look = { x: watching, y: watching };
            pose.lids = 0.3 - watching * 0.25 + blinkAt(seconds, 4.45, 0.24);
            pose.tilt = watching * 0.12;

            if (back > 0) {
                pose.reach = {
                    x: mix(0.075, Math.min(photoSide.x, 0.62), back),
                    y: mix(-0.045, photoSide.y, back),
                };
            }

            return pose;
        }

        // Waiting: a stare, then some washing, over and over.
        const turn = waited % 5;

        pose.lick =
            ease(between(turn, 0.7, 1.05)) * (1 - ease(between(turn, 3, 3.35)));
        pose.lids = Math.max(
            0.3 + blinkAt(turn, 0.3, 0.2) + blinkAt(turn, 4.2, 0.2),
            pose.lick,
        );
        pose.tilt = -pose.lick * 0.1;
        pose.look = {
            x: Math.sin(between(turn, 3.4, 4.1) * Math.PI) * 0.9,
            y: pose.lick * 0.6 + Math.sin(between(turn, 3.4, 4.1) * Math.PI),
        };

        return pose;
    }

    private drawReturning(scene: Scene) {
        const { context, rect, result, photo, progress } = scene;
        const { shelf, small, catHeight, catX } = layOut(scene);
        const grown = ease(between(progress, 0.6, 0.9));
        const board = mixRects(shelf, rect, grown);
        const top = topOf(board);
        const ducked = ease(between(progress, 0.05, 0.18)) ** 1.5;

        drawBar(context, board);

        if (ducked < 1) {
            context.save();

            if (ducked > 0) {
                clipAbove(scene, top);
            }

            drawCat(
                context,
                { x: catX, y: top + ducked * catHeight * 1.1 },
                catHeight,
                {
                    look: { x: 0, y: ducked },
                    lids: 0.1,
                    tilt: 0,
                    reach: null,
                    lick: 0,
                    tail: 1 - between(progress, 0, 0.05),
                    clock: this.clock,
                },
            );
            context.restore();
        }

        const risen = easeOutBack(between(progress, 0.2, 0.42));

        if (risen <= 0) {
            return;
        }

        const middle = {
            ...small,
            x: shelf.x + (shelf.width - small.width) / 2,
        };
        const place = mixRects(middle, rect, grown);
        const headHeight = clampTo(
            place.width * 1.25,
            catHeight * 0.6,
            catHeight,
        );
        const y = place.y + (1 - risen) * (small.height + headHeight * 0.45);

        context.save();

        if (risen < 0.99) {
            clipAbove(scene, top);
        }

        context.drawImage(
            result ?? photo,
            place.x,
            y,
            place.width,
            place.height,
        );
        drawPeekingCat(
            context,
            { x: place.x + place.width / 2, y },
            headHeight,
            Math.min(place.width / headHeight / 2, 0.33),
            1 - ease(between(progress, 0.62, 0.76)),
            this.peekingPose(progress),
        );
        context.restore();
    }

    private peekingPose(progress: number): CatPose {
        return {
            look: { x: 0, y: 0 },
            // Pleased with itself.
            lids: 0.12 + blinkAt(progress, 0.5, 0.1),
            tilt: 0,
            reach: null,
            lick: 0,
            tail: 0,
            clock: this.clock,
        };
    }
}

/** Closes and opens the eyes around a moment. */
function blinkAt(time: number, moment: number, length: number): number {
    return clamp(1 - Math.abs(time - moment) / (length / 2)) * 1.4;
}

const topOf = (board: Rect) => board.y + board.height + barHeight / 2;

function clipAbove({ context, width }: Scene, y: number) {
    context.beginPath();
    context.rect(0, 0, width, y);
    context.clip();
}

/** Both rectangles stand on their shelves, so the shelf moves along. */
function mixRects(from: Rect, to: Rect, t: number): Rect {
    return {
        x: mix(from.x, to.x, t),
        y: mix(from.y, to.y, t),
        width: mix(from.width, to.width, t),
        height: mix(from.height, to.height, t),
    };
}

/** The shelf is given as the photo that would stand on it over its full width. */
function layOut({ width, height, photo }: Scene) {
    const shelfWidth = Math.min(width * 0.62, height * 0.95);
    const shelfY = height * 0.74;
    const shelf: Rect = {
        x: width * 0.44 - shelfWidth / 2,
        y: shelfY - 100,
        width: shelfWidth,
        height: 100,
    };
    const catHeight = Math.min(shelfWidth * 0.72, height * 0.56);
    const scale = Math.min(
        (shelfWidth * 0.42) / photo.width,
        (catHeight * 0.95) / photo.height,
    );
    const small = { width: photo.width * scale, height: photo.height * scale };

    return {
        shelf,
        catHeight,
        catX: shelf.x + catHeight * 0.27,
        small: {
            ...small,
            x: shelf.x + shelfWidth * 0.55,
            y: shelfY - small.height,
        },
    };
}
