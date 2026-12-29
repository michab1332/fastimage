import { drawBar } from '../bar';
import { between, clamp, ease } from '../easing';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import fragment from './beach.frag.glsl?raw';
import { drawCrab } from './drawCrab';

type Keyframe = [time: number, level: number];

/**
 * Where the water reaches, from 0 at the bottom of the photo to 1 at its top.
 * It goes a little further, because the edge of the water is uneven.
 */
const flooded = 1.2;
const drained = -0.25;
const lowTide = 0.18;

/** In seconds: a small wave tries first, then a large one takes everything. */
const erasing: Keyframe[] = [
    [0.4, drained],
    [1.15, 0.42],
    [1.75, 0.1],
    [2.55, flooded],
    [3.5, lowTide],
];

/**
 * The photo turns into a picture made of sand, and waves wash it away. When
 * the result is ready, the next wave uncovers it on its way back to the sea.
 */
export class BeachEffect implements ConversionEffect {
    readonly durations = { destroy: 3.5, hold: 1.3, rebuild: 3 };

    private readonly program = new PhotoProgram(
        { vertex: fullscreenVertex, fragment },
        { antialias: false },
    );
    private clock = 0;
    private waited = 0;
    private water = drained;
    private washed = drained;
    private wet = drained;
    /** Where the water was when the result came. */
    private lastTide: number | null = null;
    private crab = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update(scene: Scene, seconds: number) {
        const { phase, elapsed, progress, result, rect } = scene;

        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }

        switch (phase) {
            case 'destroy':
                this.water = levelAt(erasing, elapsed);
                break;
            case 'hold':
                this.waited += seconds;
                this.water = lowTide + 0.09 * (1 - Math.cos(this.waited * 1.9));
                break;
            case 'rebuild':
                this.lastTide ??= this.water;
                this.water = levelAt(
                    [
                        [0, this.lastTide],
                        [0.32, flooded],
                        [0.76, drained],
                    ],
                    progress,
                );
                break;
        }

        this.washed = Math.max(this.washed, this.water);
        // Sand dries slower than the water leaves.
        this.wet = Math.max(this.water, this.wet - seconds * 0.35);

        if (phase !== 'destroy') {
            // It notices the coming wave and runs.
            this.crab += seconds * (phase === 'rebuild' ? 1.5 : 0.24);
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, progress } = scene;
        const { program } = this;
        const isRevealing = phase === 'rebuild' && progress > 0.32;
        const sand = {
            destroy: ease(between(scene.elapsed, 0, 0.55)),
            hold: 1,
            rebuild: 1 - ease(between(progress, 0.74, 1)),
        }[phase];

        drawBar(context, rect);

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform('uTime', this.clock);
        program.setUniform('uSand', sand);
        program.setUniform('uWater', this.water);
        program.setUniform('uWashed', this.washed);
        // Out of reach until the large wave begins to go back.
        program.setUniform('uRevealed', isRevealing ? this.water : 2);
        program.setUniform('uWet', this.wet);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        this.drawWalker(scene);
    }

    dispose() {
        this.program.dispose();
    }

    private drawWalker({ context, rect }: Scene) {
        const size = clamp(Math.min(rect.width, rect.height) / 420) * 20;
        const along = this.crab * (rect.width + size * 4) - size * 2;

        if (this.crab === 0 || this.crab > 1) {
            return;
        }

        context.save();
        context.beginPath();
        context.rect(rect.x, rect.y, rect.width, rect.height);
        context.clip();
        drawCrab(
            context,
            rect.x + along,
            rect.y +
                rect.height * 0.3 +
                Math.sin(this.crab * 9) * rect.height * 0.03,
            size,
            (along / size) * 2.4,
        );
        context.restore();
    }
}

function levelAt(keyframes: Keyframe[], time: number): number {
    const index = keyframes.findIndex(([moment]) => moment > time);
    const next = keyframes.at(index);
    const previous = keyframes[index - 1];

    // Before the first keyframe or after the last one.
    if (!next || !previous) {
        return next?.[1] ?? drained;
    }

    return (
        previous[1] +
        (next[1] - previous[1]) * ease(between(time, previous[0], next[0]))
    );
}
