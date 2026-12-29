import { drawBar } from '../bar';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Rect, Scene } from '../types';
import fragment from './blackhole.frag.glsl?raw';

type Pull = {
    /** Share of the original already swallowed. */
    fall: number;
    /** Share of the new photo already released. */
    release: number;
    /** Size of the hole, where 1 is its size while waiting. */
    hole: number;
    disk: number;
};

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * A black hole opens in the photo and drains it. The photo's colours keep
 * circling as a glowing ring until the hole releases the converted one.
 */
export class BlackHoleEffect implements ConversionEffect {
    readonly durations = { destroy: 2.1, hold: 0.6, rebuild: 1.7 };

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

    draw(scene: Scene) {
        const { context, width, height, rect } = scene;
        const { program } = this;
        const { fall, release, hole, disk } = this.pull(scene);
        const pulse = 1 + Math.sin(this.clock * 2.6) * 0.025;

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform('uTime', this.clock);
        program.setUniform('uFall', fall);
        program.setUniform('uReturn', release);
        program.setUniform('uHole', holeRadius(rect) * hole * pulse);
        program.setUniform('uDisk', disk);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }

    private pull({ phase, progress }: Scene): Pull {
        switch (phase) {
            case 'destroy':
                return {
                    fall: progress ** 2.4,
                    release: 0,
                    hole: easeOut(clamp(progress / 0.55)),
                    disk: clamp((progress - 0.35) / 0.5),
                };
            case 'hold':
                return { fall: 1, release: 0, hole: 1, disk: 1 };
            case 'rebuild':
                return {
                    fall: 1,
                    release: 1 - (1 - clamp((progress - 0.12) / 0.88)) ** 2.6,
                    // It swells for a moment before letting go.
                    hole:
                        progress < 0.12
                            ? 1 + Math.sin((progress / 0.12) * Math.PI) * 0.12
                            : 1 - clamp((progress - 0.12) / 0.6) ** 1.5,
                    disk: clamp(1 - (progress - 0.08) / 0.35),
                };
        }
    }
}

/** Large enough to notice, yet small enough for its ring to fit on the stage. */
function holeRadius({ width, height }: Rect): number {
    return Math.max(Math.min(width, height) * 0.135, 22);
}
