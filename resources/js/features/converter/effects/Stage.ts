import { drawBar } from './bar';
import { createSpring, stepSpring } from './spring';
import type { ConversionEffect, EffectPhase, Rect, Scene } from './types';

const enterDuration = 0.5;
const margin = { x: 36, y: 30 };

const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** Shows one photo at a time and plays an effect on it. */
export class Stage {
    speed = 1;

    private readonly context: CanvasRenderingContext2D;
    private size = { width: 0, height: 0 };
    private photo: ImageBitmap | null = null;
    private previousPhoto: ImageBitmap | null = null;
    private result: ImageBitmap | null = null;
    private effect: ConversionEffect | null = null;
    private pop = createSpring(1);
    private phase: 'rest' | 'enter' | EffectPhase = 'rest';
    private duration = 0;
    private elapsed = 0;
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

        return this.play('enter', enterDuration);
    }

    async destroy(effect: ConversionEffect): Promise<void> {
        this.effect = effect;
        this.phase = 'destroy';
        this.elapsed = 0;

        const scene = this.scene();

        if (scene) {
            effect.start(scene);
        }

        await this.play('destroy', effect.durations.destroy);
        await this.play('hold', effect.durations.hold);
    }

    async rebuild(result: ImageBitmap): Promise<void> {
        this.result = result;

        await this.play('rebuild', this.effect?.durations.rebuild ?? 0);

        this.photo = result;
        this.result = null;
        this.phase = 'rest';
        this.pop.value = 1.04;
        this.effect?.dispose();
        this.effect = null;
    }

    dispose() {
        cancelAnimationFrame(this.frame);
        this.onPhaseEnd = null;
        this.effect?.dispose();
        this.effect = null;
    }

    draw() {
        const { context, photo, size } = this;

        context.clearRect(0, 0, size.width, size.height);

        if (!photo || size.width === 0) {
            return;
        }

        const scene = this.scene();

        if (scene && this.effect) {
            this.effect.draw(scene);

            return;
        }

        const rect = this.photoRect(photo);

        if (this.phase === 'enter') {
            this.drawEntrance(photo, rect);
        } else {
            this.drawPhoto(photo, rect, this.pop.value);
        }

        drawBar(context, rect);
    }

    private play(phase: typeof this.phase, duration: number): Promise<void> {
        this.phase = phase;
        this.duration = duration;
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
            Math.abs(this.pop.value - 1) > 0.0005 ||
            Math.abs(this.pop.velocity) > 0.005
        );
    }

    private update(seconds: number) {
        this.elapsed += seconds;
        stepSpring(this.pop, { stiffness: 260, damping: 14 }, seconds);

        const scene = this.scene();

        if (scene) {
            this.effect?.update(scene, seconds);
        }

        if (this.phase !== 'rest' && this.elapsed >= this.duration) {
            const onPhaseEnd = this.onPhaseEnd;

            this.onPhaseEnd = null;
            onPhaseEnd?.();
        }
    }

    private scene(): Scene | null {
        const { photo, phase } = this;

        if (!photo || phase === 'rest' || phase === 'enter') {
            return null;
        }

        return {
            context: this.context,
            ...this.size,
            rect: this.photoRect(photo),
            photo,
            result: this.result,
            phase,
            elapsed: this.elapsed,
            progress: this.progress(),
        };
    }

    private progress(): number {
        return Math.min(this.elapsed / this.duration, 1);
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

    private drawPhoto(photo: ImageBitmap, rect: Rect, scale = 1) {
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

            this.drawPhoto(this.previousPhoto, {
                ...previousRect,
                y: previousRect.y + travelled,
            });
        }

        this.drawPhoto(photo, {
            ...rect,
            y: rect.y + travelled - this.size.height,
        });
    }
}
