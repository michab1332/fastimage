import { createSpring, stepSpring } from './spring';
import type { Spring, SpringConfig } from './spring';

type Rect = { x: number; y: number; width: number; height: number };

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

type PhaseName = 'rest' | 'enter' | 'shred' | 'dangle' | 'assemble' | 'fuse';

const durations: Record<Exclude<PhaseName, 'rest'>, number> = {
    enter: 0.5,
    shred: 1.1,
    dangle: 0.55,
    assemble: 0.75,
    fuse: 0.45,
};

const loose: SpringConfig = { stiffness: 90, damping: 9 };
const snappy: SpringConfig = { stiffness: 420, damping: 24 };

const barHeight = 12;
const barOverhang = 16;
const margin = { x: 36, y: 30 };
const swapInterval = 0.09;
const assembleStagger = 0.3;

const easeOut = (t: number) => 1 - (1 - t) ** 4;
const easeInOut = (t: number) =>
    t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

/**
 * A bar rises through the photo and cuts it into hanging strips. They keep
 * shuffling until the result is ready, then snap home and the bar seals them.
 */
export class Shredder {
    speed = 1;

    private readonly context: CanvasRenderingContext2D;
    private size = { width: 0, height: 0 };
    private photo: ImageBitmap | null = null;
    private previousPhoto: ImageBitmap | null = null;
    private result: ImageBitmap | null = null;
    private strips: Strip[] = [];
    private chips: Chip[] = [];
    private pop = createSpring(1);
    private phase: PhaseName = 'rest';
    private elapsed = 0;
    private clock = 0;
    private nextSwap = 0;
    private onPhaseEnd: (() => void) | null = null;
    private frame = 0;
    private lastFrameTime = 0;

    constructor(private readonly canvas: HTMLCanvasElement) {
        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error('Canvas 2D is not available');
        }

        this.context = context;
    }

    resize(width: number, height: number) {
        const ratio = window.devicePixelRatio;

        this.size = { width, height };
        this.canvas.width = Math.round(width * ratio);
        this.canvas.height = Math.round(height * ratio);
        this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
        this.context.imageSmoothingQuality = 'high';
        this.draw();
    }

    /** Shows a photo without animation. */
    show(photo: ImageBitmap | null) {
        this.photo = photo;
        this.phase = 'rest';
        this.draw();
    }

    enter(photo: ImageBitmap): Promise<void> {
        this.previousPhoto = this.photo;
        this.photo = photo;

        return this.play('enter');
    }

    async shred(): Promise<void> {
        this.cutStrips();
        await this.play('shred');
        await this.play('dangle');
    }

    async assemble(result: ImageBitmap): Promise<void> {
        this.result = result;

        for (const strip of this.strips) {
            strip.slot = strip.home;
        }

        await this.play('assemble');
        await this.play('fuse');

        this.photo = result;
        this.result = null;
        this.strips = [];
        this.phase = 'rest';
        this.pop.value = 1.04;
    }

    destroy() {
        cancelAnimationFrame(this.frame);
        this.onPhaseEnd = null;
    }

    private play(phase: PhaseName): Promise<void> {
        this.phase = phase;
        this.elapsed = 0;

        if (this.frame === 0) {
            this.lastFrameTime = performance.now();
            this.frame = requestAnimationFrame(this.tick);
        }

        return new Promise((resolve) => {
            this.onPhaseEnd = resolve;
        });
    }

    private readonly tick = (now: number) => {
        // A long frame, such as after switching tabs, must not blow up the springs.
        const seconds =
            Math.min((now - this.lastFrameTime) / 1000, 1 / 30) * this.speed;

        this.lastFrameTime = now;
        this.update(seconds);
        this.draw();

        this.frame = this.isMoving() ? requestAnimationFrame(this.tick) : 0;
    };

    private isMoving(): boolean {
        return (
            this.phase !== 'rest' ||
            this.chips.length > 0 ||
            Math.abs(this.pop.value - 1) > 0.0005 ||
            Math.abs(this.pop.velocity) > 0.005
        );
    }

    private update(seconds: number) {
        this.elapsed += seconds;
        this.clock += seconds;

        stepSpring(this.pop, { stiffness: 260, damping: 14 }, seconds);
        this.updateStrips(seconds);
        this.updateChips(seconds);

        if (this.phase !== 'rest' && this.elapsed >= durations[this.phase]) {
            const onPhaseEnd = this.onPhaseEnd;

            this.onPhaseEnd = null;
            onPhaseEnd?.();
        }
    }

    private updateStrips(seconds: number) {
        const isReturning = this.phase === 'assemble' || this.phase === 'fuse';

        if (this.phase === 'dangle' && this.clock >= this.nextSwap) {
            this.swapRandomStrips();
            this.nextSwap = this.clock + swapInterval;
        }

        for (const strip of this.strips) {
            const delay = (strip.home / this.strips.length) * assembleStagger;

            strip.released ||= isReturning && this.elapsed >= delay;

            if (strip.released) {
                strip.x.target = 0;
                strip.angle.target = 0;
            } else {
                const slack = this.phase === 'shred' ? this.progress() : 1;

                strip.x.target = this.hangingOffset(strip) * slack;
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

    private updateChips(seconds: number) {
        const photo = this.photo;

        if (this.phase === 'shred' && photo) {
            const rect = this.photoRect(photo);
            const y = Math.min(this.barY(rect), rect.y + rect.height);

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

        this.chips = this.chips.filter((chip) => chip.y < this.size.height);
    }

    private cutStrips() {
        if (!this.photo) {
            return;
        }

        const { width } = this.photoRect(this.photo);
        const count = Math.min(Math.max(Math.round(width / 17), 10), 34);

        this.strips = Array.from({ length: count }, (_, home) => ({
            home,
            slot: home,
            x: createSpring(),
            angle: createSpring(),
            released: false,
        }));
    }

    private swapRandomStrips() {
        const pick = () =>
            this.strips[Math.floor(Math.random() * this.strips.length)];
        const [first, second] = [pick(), pick()];

        if (first && second) {
            [first.slot, second.slot] = [second.slot, first.slot];
        }
    }

    private hangingOffset({ home, slot }: Strip): number {
        if (!this.photo) {
            return 0;
        }

        const stripWidth =
            this.photoRect(this.photo).width / this.strips.length;
        const fan = (slot - (this.strips.length - 1) / 2) * 1.1;

        return (slot - home) * stripWidth + fan;
    }

    private progress(): number {
        return this.phase === 'rest'
            ? 1
            : Math.min(this.elapsed / durations[this.phase], 1);
    }

    private photoRect(photo: ImageBitmap): Rect {
        const scale = Math.min(
            (this.size.width - margin.x * 2) / photo.width,
            (this.size.height - margin.y * 2) / photo.height,
        );
        const width = Math.max(photo.width * scale, 1);
        const height = Math.max(photo.height * scale, 1);

        return {
            x: (this.size.width - width) / 2,
            y: (this.size.height - height) / 2,
            width,
            height,
        };
    }

    private barY(rect: Rect): number {
        const top = rect.y;
        const bottom = rect.y + rect.height + barHeight;

        switch (this.phase) {
            case 'rest':
            case 'enter':
                return bottom;
            case 'shred':
                return bottom + (top - bottom) * easeInOut(this.progress());
            case 'dangle':
            case 'assemble':
                return top;
            case 'fuse':
                return top + (bottom - top) * easeInOut(this.progress());
        }
    }

    draw() {
        this.context.clearRect(0, 0, this.size.width, this.size.height);

        if (!this.photo || this.size.width === 0) {
            return;
        }

        const rect = this.photoRect(this.photo);
        const barY = this.barY(rect);
        const cutY = Math.min(barY, rect.y + rect.height);

        if (this.phase === 'enter') {
            this.drawEntrance(this.photo, rect);
        } else if (this.phase === 'rest') {
            this.drawWhole(this.photo, rect, this.pop.value);
        } else {
            // While shredding, the part above the bar is still the original.
            this.drawAbove(
                (this.phase === 'fuse' && this.result) || this.photo,
                rect,
                cutY,
            );
            this.drawStrips(rect, cutY);
        }

        this.drawChips(this.photo);
        this.drawBar(rect, barY);
    }

    private drawWhole(photo: ImageBitmap, rect: Rect, scale = 1) {
        const width = rect.width * scale;
        const height = rect.height * scale;

        this.context.drawImage(
            photo,
            rect.x - (width - rect.width) / 2,
            rect.y - (height - rect.height) / 2,
            width,
            height,
        );
    }

    private drawEntrance(photo: ImageBitmap, rect: Rect) {
        const travelled = easeOut(this.progress()) * this.size.height;

        if (this.previousPhoto) {
            const previousRect = this.photoRect(this.previousPhoto);

            this.drawWhole(this.previousPhoto, {
                ...previousRect,
                y: previousRect.y + travelled,
            });
        }

        this.drawWhole(photo, {
            ...rect,
            y: rect.y + travelled - this.size.height,
        });
    }

    private drawAbove(photo: ImageBitmap, rect: Rect, cutY: number) {
        const height = cutY - rect.y;

        if (height <= 0) {
            return;
        }

        this.context.drawImage(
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

    private drawStrips(rect: Rect, cutY: number) {
        const { context } = this;
        const length = rect.y + rect.height - cutY;
        const stripWidth = rect.width / this.strips.length;

        if (length <= 0) {
            return;
        }

        for (const strip of this.strips) {
            const photo = (strip.released && this.result) || this.photo;

            if (!photo) {
                continue;
            }

            const sourceWidth = photo.width / this.strips.length;
            const sourceY = ((cutY - rect.y) / rect.height) * photo.height;

            context.save();
            context.translate(
                rect.x + (strip.home + 0.5) * stripWidth + strip.x.value,
                cutY,
            );
            context.rotate(strip.angle.value);
            context.drawImage(
                photo,
                strip.home * sourceWidth,
                sourceY,
                sourceWidth,
                photo.height - sourceY,
                -stripWidth / 2 + 0.5,
                0,
                stripWidth - 1,
                length,
            );
            context.restore();
        }
    }

    private drawChips(photo: ImageBitmap) {
        for (const { x, y, size, sourceX, sourceY } of this.chips) {
            this.context.drawImage(
                photo,
                sourceX,
                sourceY,
                8,
                8,
                x,
                y,
                size,
                size,
            );
        }
    }

    private drawBar(rect: Rect, y: number) {
        const { context } = this;
        const shake =
            this.phase === 'shred' ? Math.sin(this.clock * 130) * 0.8 : 0;

        context.fillStyle = getComputedStyle(this.canvas).color;
        context.beginPath();
        context.roundRect(
            rect.x - barOverhang + shake,
            y - barHeight / 2,
            rect.width + barOverhang * 2,
            barHeight,
            barHeight / 2,
        );
        context.fill();
    }
}
