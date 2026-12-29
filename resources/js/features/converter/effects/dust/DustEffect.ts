import { drawBar } from '../bar';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import fragment from './dust.frag.glsl?raw';
import vertex from './dust.vert.glsl?raw';

const grainSize = 2.4;
const maxGrains = 60_000;
/** The photo flashes and stands still for a moment before it falls apart. */
const snapDuration = 0.28;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * A snap, and the photo blows away as dust. The grains circle like a flock
 * of birds until the result is ready, then settle into the new photo.
 */
export class DustEffect implements ConversionEffect {
    readonly durations = { destroy: 2.5, hold: 0.7, rebuild: 1.9 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: false },
    );
    private grid = { columns: 1, rows: 1 };
    private clock = 0;
    private hasResult = false;

    constructor() {
        const { gl } = this.program;

        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    start({ photo, rect }: Scene) {
        const size = Math.max(
            grainSize,
            Math.sqrt((rect.width * rect.height) / maxGrains),
        );

        this.grid = {
            columns: Math.ceil(rect.width / size),
            rows: Math.ceil(rect.height / size),
        };
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw({ context, width, height, rect, phase, elapsed, progress }: Scene) {
        const { program, grid, durations } = this;
        const scatter =
            phase === 'destroy'
                ? clamp(
                      (elapsed - snapDuration) /
                          (durations.destroy - snapDuration),
                  )
                : 1;
        const gather = phase === 'rebuild' ? progress : 0;
        const flash = phase === 'destroy' ? 0.75 * Math.exp(-elapsed * 14) : 0;

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform('uGrid', grid.columns, grid.rows);
        program.setUniform('uTime', this.clock);
        program.setUniform('uScatter', scatter);
        program.setUniform('uGather', gather);
        program.setUniform('uMix', clamp(gather / 0.35));
        program.setUniform('uFlash', flash);
        program.gl.drawArrays(program.gl.POINTS, 0, grid.columns * grid.rows);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }
}
