import { drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, ease, easeOut, random } from '../easing';
import type { Point } from '../glass/shatter';
import type { ConversionEffect, Scene } from '../types';
import { cutPhoto } from './cutPhoto';
import type { Cut, Piece } from './cutPhoto';
import { drawPetals, drawSheathing, drawSlash } from './drawSword';

/** Moments of the first phase, in seconds. */
const cutTimes = [0.55, 1, 1.1, 1.19, 1.27, 1.34];
const stripOpensAt = 1.62;
const clickAt = 2.45;
const stripClosesAt = 2.68;
const fallsApartAt = 2.6;
/** Moments of the last phase, from 0 to 1. */
const wholeAt = 0.52;

/** How far the parts slide along each cut; the first one goes the furthest. */
const slides = [0.15, 0.05, 0.045, 0.05, 0.04, 0.045];

/**
 * A few flashes in the dark and nothing seems to happen, until the sword is
 * back in its sheath and the photo falls apart. Later the cuts heal.
 */
export class SwordEffect implements ConversionEffect {
    readonly durations = { destroy: 3.9, hold: 1.2, rebuild: 2.9 };

    private cuts: Cut[] = [];
    private pieces: Piece[] = [];
    /** Size of the photo when it was cut; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private clock = 0;

    start({ rect: { width, height } }: Scene) {
        const lean = Math.atan2(height, width);
        const angles = [-0.75, 0.62, -1.35, 1.6, -0.2, 0.95];

        this.size = { width, height };
        this.cuts = angles.map((angle, index) => ({
            // Follows the diagonal, so wide and tall photos are cut across too.
            angle:
                index < 2
                    ? angle * lean * 1.1
                    : angle + (Math.random() - 0.5) * 0.35,
            through: {
                x: width * (0.5 + (index === 0 ? 0 : spread(0.24))),
                y: height * (0.5 + (index === 0 ? 0 : spread(0.24))),
            },
        }));
        this.pieces = cutPhoto(width, height, this.cuts);
    }

    update(_scene: Scene, seconds: number) {
        this.clock += seconds;
    }

    draw(scene: Scene) {
        const { context, rect, phase, elapsed, progress } = scene;
        const dark = {
            destroy: ease(between(elapsed, 0, 0.45)),
            hold: 1,
            rebuild: 1 - ease(between(progress, 0.68, 1)),
        }[phase];
        const apart = {
            destroy: this.fallingApart(elapsed),
            hold: 1,
            rebuild: 1 - between(progress, 0.02, wholeAt) ** 2.4,
        }[phase];

        drawDarkness(scene, dark, '9 7 18');
        drawBar(context, rect);
        drawPetals(context, scene, this.clock, dark);

        if (apart > 0) {
            this.drawPieces(scene, apart);
        } else {
            this.drawWhole(scene);
        }

        this.drawSlashes(scene);

        if (phase === 'destroy' && elapsed > stripOpensAt) {
            const since = elapsed - clickAt;

            drawSheathing(
                context,
                scene,
                between(elapsed, stripOpensAt, stripOpensAt + 0.14) *
                    (1 - between(elapsed, stripClosesAt, stripClosesAt + 0.12)),
                // Slowly at first, then the rest at once.
                between(elapsed, stripOpensAt + 0.05, clickAt - 0.1) * 0.7 +
                    between(elapsed, clickAt - 0.09, clickAt) ** 2 * 0.3,
                since < 0 ? 0 : Math.exp(-since * 9),
            );
        }
    }

    dispose() {}

    /** The parts slip a little, hang for a moment and drift away. */
    private fallingApart(elapsed: number): number {
        const time = between(elapsed, fallsApartAt, this.durations.destroy);

        return easeOut(between(time, 0, 0.25)) * 0.14 + ease(time) * 0.86;
    }

    private drawWhole({
        context,
        rect,
        photo,
        result,
        phase,
        elapsed,
        progress,
    }: Scene) {
        const isRebuilding = phase === 'rebuild';

        context.drawImage(
            isRebuilding ? (result ?? photo) : photo,
            rect.x,
            rect.y,
            rect.width,
            rect.height,
        );
        context.save();
        context.beginPath();
        context.rect(rect.x, rect.y, rect.width, rect.height);
        context.clip();

        // The cuts are there, but only as thin as a hair.
        for (const [index, cut] of this.cuts.entries()) {
            const { x, y } = this.onStage(cut.through, rect);
            const reach = rect.width + rect.height;
            const strength = isRebuilding
                ? 1 - ease(between(progress, wholeAt, 0.84))
                : between(
                      elapsed,
                      cutTimes[index] ?? 0,
                      (cutTimes[index] ?? 0) + 0.05,
                  ) * 0.5;

            if (strength <= 0) {
                continue;
            }

            context.strokeStyle = `rgb(235 242 255 / ${strength})`;
            context.lineWidth = isRebuilding ? 0.8 + strength * 2.4 : 0.8;
            context.beginPath();
            context.moveTo(
                x - Math.cos(cut.angle) * reach,
                y - Math.sin(cut.angle) * reach,
            );
            context.lineTo(
                x + Math.cos(cut.angle) * reach,
                y + Math.sin(cut.angle) * reach,
            );
            context.stroke();
        }

        context.restore();
    }

    private drawPieces(scene: Scene, apart: number) {
        const { context, rect, photo, result, phase, progress } = scene;
        const scale = rect.width / this.size.width;
        const unit = Math.sqrt(rect.width * rect.height);
        // Makes room for the parts around the photo.
        const zoom = 1 - apart * 0.2;
        const middle = {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2 - apart * rect.height * 0.02,
        };

        for (const [
            index,
            { corners, center, sides },
        ] of this.pieces.entries()) {
            const shift = { x: 0, y: 0 };

            for (const [order, side] of sides.entries()) {
                const { angle } = this.cuts[order] ?? { angle: 0 };
                const along = side * (slides[order] ?? 0) * unit * apart;
                const away = side * 0.022 * unit * apart;

                shift.x += Math.cos(angle) * along - Math.sin(angle) * away;
                shift.y += Math.sin(angle) * along + Math.cos(angle) * away;
            }

            const seed = random(index + 0.5);
            const floating =
                Math.sin(this.clock * (0.9 + seed * 0.7) + index * 2) *
                unit *
                0.012 *
                apart;
            const shape = new Path2D();

            for (const { x, y } of corners) {
                shape.lineTo((x - center.x) * scale, (y - center.y) * scale);
            }

            shape.closePath();
            context.save();
            context.translate(
                middle.x +
                    ((center.x - this.size.width / 2) * scale + shift.x) * zoom,
                middle.y +
                    ((center.y - this.size.height / 2) * scale + shift.y) *
                        zoom +
                    floating,
            );
            context.rotate((seed - 0.5) * 0.34 * apart);
            context.scale(zoom, zoom);

            const drawImage = (image: ImageBitmap) =>
                context.drawImage(
                    image,
                    -center.x * scale,
                    -center.y * scale,
                    rect.width,
                    rect.height,
                );
            const turnsAt = 0.06 + seed * 0.22;
            const converted =
                phase === 'rebuild' && result
                    ? between(progress, turnsAt, turnsAt + 0.08)
                    : 0;

            context.save();
            context.clip(shape);

            if (converted < 1) {
                drawImage(photo);
            }

            if (converted > 0 && result) {
                context.globalAlpha = converted;
                drawImage(result);
                // A gleam runs over the part as it changes.
                context.globalAlpha =
                    1 - between(progress, turnsAt + 0.03, turnsAt + 0.16);
                context.fillStyle = 'rgb(235 242 255 / 0.75)';
                context.fill(shape);
            }

            context.restore();
            context.strokeStyle = `rgb(235 242 255 / ${0.55 * Math.min(apart * 4, 1)})`;
            context.lineWidth = 1.2;
            context.stroke(shape);
            context.restore();
        }
    }

    private drawSlashes({ context, rect, phase, elapsed, progress }: Scene) {
        const reach = Math.hypot(rect.width, rect.height) * 1.35;

        for (const [index, { through, angle }] of this.cuts.entries()) {
            const isFirst = index === 0;
            let t = 0;

            if (phase === 'destroy') {
                const start = cutTimes[index] ?? 0;

                t = between(elapsed, start, start + (isFirst ? 0.42 : 0.28));
            } else if (phase === 'rebuild') {
                // The same flashes backwards, and the first one comes last.
                const end = wholeAt + 0.02 - index * 0.035;

                t = 1 - between(progress, end - 0.09, end);
            }

            drawSlash(
                context,
                this.onStage(through, rect),
                index % 2 === 0 ? angle : angle + Math.PI,
                reach * (isFirst ? 1.15 : 0.95),
                t,
            );
        }
    }

    private onStage({ x, y }: Point, rect: Scene['rect']): Point {
        const scale = rect.width / this.size.width;

        return { x: rect.x + x * scale, y: rect.y + y * scale };
    }
}

const spread = (range: number) => (Math.random() - 0.5) * range;
