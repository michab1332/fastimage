import { barY, drawBar } from '../bar';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Rect, Scene } from '../types';
import fragment from './charge.frag.glsl?raw';

type Charge = {
    /** Strength of the aura; above 1 while it bursts. */
    power: number;
    glow: number;
    burst: number;
    scale: number;
    /** How far the photo shakes, in pixels. */
    shake: number;
    /** Size of the crumbs floating up from the bar. */
    crumbs: number;
};

const chargedScale = 0.62;
/** Share of the freed space left above the photo, where the flames are longest. */
const spaceAbove = 0.72;
/** Share of the rebuild in which the photo pulls itself together to burst. */
const windUp = 0.16;
const crumbCount = 18;

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const easeInOut = (t: number) => t * t * (3 - 2 * t);
/** Shoots past 1 before it settles there. */
const easeOutBack = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** A repeatable random number from 0 to 1. */
const random = (seed: number) => {
    const value = Math.sin(seed * 127.1) * 43758.5453;

    return value - Math.floor(value);
};

/**
 * The photo gathers energy: it shakes, glows and rises in a golden aura until
 * it is white-hot. When the result is ready, it bursts into the new photo.
 */
export class ChargeEffect implements ConversionEffect {
    readonly durations = { destroy: 2.3, hold: 0.7, rebuild: 1.5 };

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
        const { program, clock } = this;
        const charge = this.charge(scene);
        const body = {
            width: rect.width * charge.scale,
            height: rect.height * charge.scale,
        };

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform(
            'uBody',
            rect.x +
                (rect.width - body.width) / 2 +
                Math.sin(clock * 71) * charge.shake,
            rect.y +
                (rect.height - body.height) * spaceAbove +
                Math.sin(clock * 59 + 1) * charge.shake * 0.6,
            body.width,
            body.height,
        );
        program.setUniform('uTime', clock);
        program.setUniform('uPower', charge.power);
        program.setUniform('uGlow', charge.glow);
        program.setUniform('uBurst', charge.burst);
        program.setUniform('uShowResult', charge.burst > 0 ? 1 : 0);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        context.drawImage(program.canvas, 0, 0, width, height);

        drawBar(context, rect, 0, Math.sin(clock * 67) * charge.shake * 0.4);
        this.drawCrumbs(context, rect, charge.crumbs);
    }

    dispose() {
        this.program.dispose();
    }

    private charge({ phase, progress }: Scene): Charge {
        const pulse = Math.sin(this.clock * 9);

        switch (phase) {
            case 'destroy': {
                const gathered = easeInOut(clamp((progress - 0.12) / 0.75));

                return {
                    power: gathered * (0.95 + pulse * 0.05),
                    glow: clamp((progress - 0.45) / 0.55) ** 1.6,
                    burst: 0,
                    scale: 1 - (1 - chargedScale) * gathered,
                    shake: 3.2 * clamp(progress / 0.6),
                    crumbs: gathered,
                };
            }
            case 'hold':
                return {
                    power: 0.95 + pulse * 0.05,
                    glow: 1,
                    burst: 0,
                    scale: chargedScale,
                    shake: 3.2,
                    crumbs: 1,
                };
            case 'rebuild': {
                const squeeze = easeInOut(clamp(progress / windUp));

                if (progress < windUp) {
                    return {
                        power: 0.95 - squeeze * 0.55,
                        glow: 1,
                        burst: 0,
                        scale: chargedScale - squeeze * 0.1,
                        shake: 3.2 + squeeze * 2,
                        crumbs: 1,
                    };
                }

                const release = (progress - windUp) / (1 - windUp);
                const smallest = chargedScale - 0.1;

                return {
                    power: 1.25 * clamp(1 - release / 0.55) ** 1.4,
                    glow: clamp(1 - (release - 0.08) / 0.5) ** 1.5,
                    burst: clamp(0.02 + release / 0.7),
                    scale:
                        smallest +
                        (1 - smallest) * easeOutBack(clamp(release / 0.6)),
                    shake: 4 * clamp(1 - release / 0.5),
                    crumbs: clamp(1 - release / 0.3),
                };
            }
        }
    }

    /** Bits of the bar lose their weight and float up beside the photo. */
    private drawCrumbs(
        context: CanvasRenderingContext2D,
        rect: Rect,
        size: number,
    ) {
        if (size === 0) {
            return;
        }

        const rise = Math.min(rect.height * 0.8, 300);

        for (let crumb = 0; crumb < crumbCount; crumb++) {
            const travelled =
                this.clock * (0.3 + random(crumb) * 0.4) + random(crumb + 50);
            const life = travelled % 1;
            // Another place on the bar each time.
            const x = random(crumb + 100 + Math.floor(travelled) * 7);
            const side =
                (2.5 + random(crumb + 200) * 6) *
                size *
                Math.sin(life * Math.PI);

            context.save();
            context.translate(
                rect.x - 14 + x * (rect.width + 28),
                barY(rect, 0) - life ** 1.4 * rise,
            );
            context.rotate(random(crumb + 300) * 6 + life * 3);
            context.fillRect(-side / 2, -side / 2, side, side * 0.8);
            context.restore();
        }
    }
}
