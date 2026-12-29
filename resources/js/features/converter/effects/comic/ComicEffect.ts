import { messages } from '../../messages';
import { drawBar } from '../bar';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import fragment from './comic.frag.glsl?raw';
import { drawBang } from './drawBang';

/** Drawn cartoons change their picture this many times a second. */
const picturesPerSecond = 14;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
/** How much of the part between two moments has passed, from 0 to 1. */
const between = (value: number, from: number, to: number) =>
    clamp((value - from) / (to - from));
/** Shoots past 1 before it settles there. */
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/**
 * The photo turns into a printed comic and breaks into panels that keep
 * jumping between styles, until the new photo lands in them with a bang.
 */
export class ComicEffect implements ConversionEffect {
    readonly durations = { destroy: 2.2, hold: 1.1, rebuild: 2.2 };

    private readonly program = new PhotoProgram(
        { vertex: fullscreenVertex, fragment },
        { antialias: false },
    );
    private clock = 0;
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

    draw({ context, width, height, rect, phase, elapsed }: Scene) {
        const { program, durations } = this;
        const drawnAt =
            Math.floor(elapsed * picturesPerSecond) / picturesPerSecond;
        const progress = drawnAt / durations[phase];
        const { print, split, wild, change } = {
            destroy: {
                print: between(elapsed / durations.destroy, 0.02, 0.4),
                split: easeOutBack(between(progress, 0.46, 0.6)),
                wild: progress > 0.6 ? 1 : 0,
                change: 0,
            },
            hold: { print: 1, split: 1, wild: 1, change: 0 },
            rebuild: {
                print: 1 - between(elapsed / durations.rebuild, 0.64, 0.97),
                split: 1 - between(progress, 0.52, 0.62),
                wild: 1,
                change: between(progress, 0, 0.42),
            },
        }[phase];

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform('uTime', this.clock);
        program.setUniform('uPrint', print);
        program.setUniform('uSplit', split);
        program.setUniform('uWild', wild);
        program.setUniform('uReturn', change);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawBar(context, rect);

        if (phase === 'rebuild') {
            const size =
                easeOutBack(between(progress, 0.38, 0.47)) *
                (1 - between(progress, 0.68, 0.74));

            drawBang(context, messages.bang, {
                x: rect.x + rect.width / 2,
                y: rect.y + rect.height / 2,
                radius:
                    Math.min(Math.max(rect.width, 190), rect.height, 480) *
                    0.44 *
                    size,
                // It trembles from one picture to the next.
                angle: -0.12 + Math.sin(drawnAt * 90) * 0.025,
            });
        }
    }

    dispose() {
        this.program.dispose();
    }
}
