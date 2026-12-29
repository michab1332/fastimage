import { barY, drawBar } from '../bar';
import { createSpring, stepSpring } from '../spring';
import type { Spring, SpringConfig } from '../spring';
import type { ConversionEffect, Rect, Scene } from '../types';

type Strip = {
    /** Position in the photo. */
    home: number;
    /** Position it currently hangs in. */
    slot: number;
    x: Spring;
    angle: Spring;
    released: boolean;
};

type Chip = {
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
    size: number;
    sourceX: number;
    sourceY: number;
};

const loose: SpringConfig = { stiffness: 90, damping: 9 };
const snappy: SpringConfig = { stiffness: 420, damping: 24 };

const swapInterval = 0.09;
const releaseStagger = 0.3;
const assembleDuration = 0.75;
const fuseDuration = 0.45;

const easeInOut = (t: number) =>
    t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

/**
 * A bar rises through the photo and cuts it into hanging strips. They keep
 * shuffling until the result is ready, then snap home and the bar seals them.
 */
export class ShredderEffect implements ConversionEffect {
    readonly durations = {
        destroy: 1.1,
        hold: 0.55,
        rebuild: assembleDuration + fuseDuration,
    };

    private strips: Strip[] = [];
    private chips: Chip[] = [];
    private clock = 0;
    private nextSwap = 0;

    start({ rect }: Scene) {
        const count = Math.min(Math.max(Math.round(rect.width / 17), 10), 34);

        this.strips = Array.from({ length: count }, (_, home) => ({
            home,
            slot: home,
            x: createSpring(),
            angle: createSpring(),
            released: false,
        }));
    }

    update(scene: Scene, seconds: number) {
        this.clock += seconds;
        this.updateStrips(scene, seconds);
        this.updateChips(scene, seconds);
    }

    draw(scene: Scene) {
        const { context, rect, photo, result } = scene;
        const lift = this.barLift(scene);
        const cutY = Math.min(barY(rect, lift), rect.y + rect.height);

        // While shredding, the part above the bar is still the original.
        this.drawAbove(context, result ?? photo, rect, cutY);
        this.drawStrips(scene, cutY);
        this.drawChips(scene);
        drawBar(
            context,
            rect,
            lift,
            scene.phase === 'destroy' ? Math.sin(this.clock * 130) * 0.8 : 0,
        );
    }

    dispose() {
        this.strips = [];
        this.chips = [];
    }

    private barLift({ phase, progress, elapsed }: Scene): number {
        switch (phase) {
            case 'destroy':
                return easeInOut(progress);
            case 'hold':
                return 1;
            case 'rebuild': {
                const fused = (elapsed - assembleDuration) / fuseDuration;

                return 1 - easeInOut(Math.min(Math.max(fused, 0), 1));
            }
        }
    }

    private updateStrips(scene: Scene, seconds: number) {
        const { phase, elapsed, progress, rect } = scene;

        if (phase === 'hold' && this.clock >= this.nextSwap) {
            this.swapRandomStrips();
            this.nextSwap = this.clock + swapInterval;
        }

        for (const strip of this.strips) {
            const delay = (strip.home / this.strips.length) * releaseStagger;

            strip.released ||= phase === 'rebuild' && elapsed >= delay;

            if (strip.released) {
                strip.x.target = 0;
                strip.angle.target = 0;
            } else {
                const slack = phase === 'destroy' ? progress : 1;

                strip.x.target = this.hangingOffset(strip, rect) * slack;
                strip.angle.target =
                    Math.sin(this.clock * 4.2 + strip.home * 1.7) *
                    0.055 *
                    slack;
            }

            const config = strip.released ? snappy : loose;

            stepSpring(strip.x, config, seconds);
            stepSpring(strip.angle, config, seconds);
        }
    }

    private updateChips(scene: Scene, seconds: number) {
        const { phase, photo, rect, height } = scene;

        if (phase === 'destroy') {
            const y = Math.min(
                barY(rect, this.barLift(scene)),
                rect.y + rect.height,
            );

            for (let count = 0; count < 2; count++) {
                const offset = Math.random();

                this.chips.push({
                    x: rect.x + offset * rect.width,
                    y,
                    velocityX: (Math.random() - 0.5) * 140,
                    velocityY: -Math.random() * 120,
                    size: 2 + Math.random() * 3,
                    sourceX: offset * (photo.width - 8),
                    sourceY:
                        ((y - rect.y) / rect.height) *
                        Math.max(photo.height - 8, 0),
                });
            }
        }

        for (const chip of this.chips) {
            chip.velocityY += 900 * seconds;
            chip.x += chip.velocityX * seconds;
            chip.y += chip.velocityY * seconds;
        }

        this.chips = this.chips.filter((chip) => chip.y < height);
    }

    private swapRandomStrips() {
        const pick = () =>
            this.strips[Math.floor(Math.random() * this.strips.length)];
        const [first, second] = [pick(), pick()];

        if (first && second) {
            [first.slot, second.slot] = [second.slot, first.slot];
        }
    }

    private hangingOffset({ home, slot }: Strip, rect: Rect): number {
        const stripWidth = rect.width / this.strips.length;
        const fan = (slot - (this.strips.length - 1) / 2) * 1.1;

        return (slot - home) * stripWidth + fan;
    }

    private drawAbove(
        context: CanvasRenderingContext2D,
        photo: ImageBitmap,
        rect: Rect,
        cutY: number,
    ) {
        const height = cutY - rect.y;

        if (height <= 0) {
            return;
        }

        context.drawImage(
            photo,
            0,
            0,
            photo.width,
            (height / rect.height) * photo.height,
            rect.x,
            rect.y,
            rect.width,
            height,
        );
    }

    private drawStrips({ context, rect, photo, result }: Scene, cutY: number) {
        const length = rect.y + rect.height - cutY;
        const stripWidth = rect.width / this.strips.length;

        if (length <= 0) {
            return;
        }

        for (const strip of this.strips) {
            const source = (strip.released && result) || photo;
            const sourceWidth = source.width / this.strips.length;
            const sourceY = ((cutY - rect.y) / rect.height) * source.height;

            context.save();
            context.translate(
                rect.x + (strip.home + 0.5) * stripWidth + strip.x.value,
                cutY,
            );
            context.rotate(strip.angle.value);
            context.drawImage(
                source,
                strip.home * sourceWidth,
                sourceY,
                sourceWidth,
                source.height - sourceY,
                -stripWidth / 2 + 0.5,
                0,
                stripWidth - 1,
                length,
            );
            context.restore();
        }
    }

    private drawChips({ context, photo }: Scene) {
        for (const { x, y, size, sourceX, sourceY } of this.chips) {
            context.drawImage(photo, sourceX, sourceY, 8, 8, x, y, size, size);
        }
    }
}
