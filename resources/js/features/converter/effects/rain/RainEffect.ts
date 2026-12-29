import { drawBar } from '../bar';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import { drawGlyphs, sheetSize } from './glyphs';
import fragment from './rain.frag.glsl?raw';

const cell = { width: 11, height: 14 };

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/**
 * Drops turn the photo into falling green code. Once the result is ready, the
 * glyphs light up in its shape and the next drops uncover the photo itself.
 */
export class RainEffect implements ConversionEffect {
    readonly durations = { destroy: 2, hold: 0.9, rebuild: 2.3 };

    private readonly program = new PhotoProgram(
        { vertex: fullscreenVertex, fragment },
        { antialias: false },
    );
    private clock = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
        this.program.setExtraTexture('uGlyphs', drawGlyphs());
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw({ context, width, height, rect, phase, progress }: Scene) {
        const { program } = this;
        const isRebuilding = phase === 'rebuild';
        const imprint = {
            destroy: 1 - clamp((progress - 0.5) / 0.5),
            hold: 0,
            rebuild: clamp(progress / 0.3),
        }[phase];

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform('uRect', rect.x, rect.y, rect.width, rect.height);
        program.setUniform(
            'uGrid',
            Math.ceil(rect.width / cell.width),
            Math.ceil(rect.height / cell.height),
        );
        program.setUniform('uSheetSize', sheetSize);
        program.setUniform('uTime', this.clock);
        program.setUniform('uFall', phase === 'destroy' ? progress : 1);
        program.setUniform(
            'uReturn',
            // Never quite 0, so that the glyphs already show the new photo.
            isRebuilding ? Math.max((progress - 0.4) / 0.6, 0.0001) : 0,
        );
        program.setUniform('uImprint', imprint);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }
}
