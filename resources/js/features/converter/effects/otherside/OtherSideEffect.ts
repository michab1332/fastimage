import { drawBar } from '../bar';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import fragment from './otherside.frag.glsl?raw';

type Passage = {
    /** Angle of the flip in radians; a full turn brings the photo back. */
    turn: number;
    gloom: number;
    storm: number;
    vines: number;
};

/** The photo shrinks a little to leave room for the fog around it. */
const smallest = 0.84;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const ease = (t: number) => t * t * (3 - 2 * t);
/** How much of the part between two moments has passed, from 0 to 1. */
const between = (progress: number, from: number, to: number) =>
    clamp((progress - from) / (to - from));

/**
 * The photo flickers like a failing lamp and flips upside down into its cold,
 * overgrown twin. Another flip brings it back converted.
 */
export class OtherSideEffect implements ConversionEffect {
    readonly durations = { destroy: 2.5, hold: 1, rebuild: 2 };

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
        const { context, width, height, rect, phase } = scene;
        const { program } = this;
        const { turn, gloom, storm, vines } = passage(scene);
        const scale =
            1 - (1 - smallest) * Math.max(storm, Math.sin(turn / 2) ** 2);

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform(
            'uBody',
            rect.x + (rect.width * (1 - scale)) / 2,
            rect.y + (rect.height * (1 - scale)) / 2,
            rect.width * scale,
            rect.height * scale,
        );
        program.setUniform('uTime', this.clock);
        program.setUniform('uTurn', turn);
        program.setUniform('uGloom', gloom);
        program.setUniform('uStorm', storm);
        program.setUniform('uVines', vines);
        program.setUniform('uShowResult', phase === 'rebuild' ? 1 : 0);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawBar(context, rect);
    }

    dispose() {
        this.program.dispose();
    }
}

function passage({ phase, progress }: Scene): Passage {
    switch (phase) {
        case 'destroy':
            return {
                turn: Math.PI * ease(between(progress, 0.36, 0.74)),
                gloom: flicker(progress),
                storm: ease(between(progress, 0.42, 0.8)),
                vines: ease(between(progress, 0.62, 1)),
            };
        case 'hold':
            return { turn: Math.PI, gloom: 1, storm: 1, vines: 1 };
        case 'rebuild':
            return {
                turn: Math.PI * (1 + ease(between(progress, 0.2, 0.72))),
                gloom: 1 - ease(between(progress, 0.55, 0.95)),
                storm: 1 - ease(between(progress, 0.35, 0.75)),
                vines: 1 - ease(between(progress, 0, 0.45)),
            };
    }
}

/** Two dips of a failing lamp, then darkness. Slow enough not to strobe. */
function flicker(progress: number): number {
    const dip = (at: number) => Math.exp(-(((progress - at) / 0.028) ** 2));

    return Math.max(
        dip(0.08) * 0.55,
        dip(0.22) * 0.85,
        ease(between(progress, 0.29, 0.42)),
    );
}
