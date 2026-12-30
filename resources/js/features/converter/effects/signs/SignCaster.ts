import { drawDarkness } from '../darkness';
import { between, ease, easeOut } from '../easing';
import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import type { Scene } from '../types';
import { drawGlyph, glyphs } from './drawGlyph';
import fragment from './hand.frag.glsl?raw';

/** When the sign leaves the hand, in seconds. */
export const castAt = 1.15;
const handGoneAt = 1.75;
/** Pixels of the hand per pixel of the stage; every one of them is expensive. */
const sharpness = 0.8;

export type Sign = {
    glyph: keyof typeof glyphs;
    /** Red, green and blue: '255 190 60'. */
    color: string;
    /** How far each finger bends, from the thumb to the little one. */
    bends: [number, number, number, number, number];
};

type Finger = {
    x: number;
    y: number;
    length: number;
    radius: number;
    lean: number;
};

const fingers: Finger[] = [
    { x: 0.2, y: -0.125, length: 0.31, radius: 0.066, lean: 0.6 },
    { x: 0.166, y: 0.07, length: 0.375, radius: 0.0575, lean: 0.12 },
    { x: 0.049, y: 0.096, length: 0.41, radius: 0.06, lean: 0.02 },
    { x: -0.069, y: 0.074, length: 0.38, radius: 0.0565, lean: -0.08 },
    { x: -0.176, y: 0.022, length: 0.305, radius: 0.049, lean: -0.19 },
];

/** How thick a finger is at each joint and at the tip. */
const thickness = [1, 0.97, 0.87, 0.8];

/** A gloved hand rises before the photo, draws a glowing sign and casts it. */
export class SignCaster {
    private readonly program = new PhotoProgram({
        vertex: fullscreenVertex,
        fragment,
    });

    constructor(private readonly sign: Sign) {}

    draw(scene: Scene, time: number) {
        if (time > handGoneAt) {
            return;
        }

        const { context, width, height } = scene;
        const { color, glyph } = this.sign;
        const size = Math.min(width, height);
        const windUp = ease(between(time, 0.85, 1.06));
        const thrust = easeOut(between(time, 1.06, castAt + 0.05));
        const released = between(time, castAt, castAt + 0.42);
        const shown =
            easeOut(between(time, 0.05, 0.5)) -
            between(time, castAt + 0.12, handGoneAt) ** 2;
        const drawn = between(time, 0.32, 0.92);
        const middle = { x: width / 2, y: height * 0.44 };

        // The photo dims too, or the sign would get lost on a bright one.
        drawDarkness(scene, Math.max(shown, 0) * 0.55, '8 6 4');
        drawGlyph(context, glyphs[glyph], {
            center: middle,
            radius: size * 0.25 * (1 - windUp * 0.1 + easeOut(released) * 1.3),
            drawn,
            strength: 1 - released,
            color,
        });

        const handSize = size * 1.04 * (1 + windUp * 0.07 - thrust * 0.16);

        this.renderHand(
            handSize,
            // The hand opens at the very last moment.
            1 - thrust,
            drawn * (1 + Math.sin(time * 40) * 0.05) * (1 - released) +
                thrust * (1 - released),
        );

        context.save();
        context.translate(
            middle.x - size * 0.03 + Math.sin(time * 7) * size * 0.012,
            height * 0.76 - thrust * size * 0.05 + (1 - shown) * size * 0.95,
        );
        context.rotate(0.08 + (1 - shown) * 0.3 - thrust * 0.05);
        context.drawImage(
            this.program.canvas,
            -handSize / 2,
            -handSize / 2,
            handSize,
            handSize,
        );
        context.restore();
        fadeBottom(scene);
    }

    dispose() {
        this.program.dispose();
    }

    private renderHand(size: number, tension: number, power: number) {
        const { program } = this;
        const pixels = size * sharpness;

        program.setUniform('uPixelRatio', program.prepare(pixels, pixels));
        program.setUniform('uStage', pixels, pixels);
        program.setUniform('uPower', power);
        program.setUniform(
            'uGlow',
            ...this.sign.color.split(' ').map((part) => Number(part) / 255),
        );

        for (const [index, finger] of fingers.entries()) {
            const bend =
                (this.sign.bends[index] ?? 0) * (0.35 + tension * 0.65);

            this.setFinger(index, finger, bend, 1.25 - tension * 0.25);
        }

        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
    }

    /** A bent finger points away from the viewer, more with every joint. */
    private setFinger(
        index: number,
        { x, y, length, radius, lean }: Finger,
        bend: number,
        spread: number,
    ) {
        const joint = { x, y, z: 0 };

        for (const [part, share] of [0.45, 0.31, 0.24, 0].entries()) {
            this.program.setUniform(
                `uJoints[${index * 4 + part}]`,
                joint.x,
                joint.y,
                joint.z,
                radius * (thickness[part] ?? 1),
            );

            const angle = bend * (0.55 + part * 0.85);
            const forward = Math.cos(angle) * length * share;

            joint.x += Math.sin(lean * spread) * forward;
            joint.y += Math.cos(lean * spread) * forward;
            joint.z -= Math.sin(angle) * length * share;
        }
    }
}

/** The arm goes on below the stage, so it must not end with a hard edge. */
function fadeBottom({ context, width, height }: Scene) {
    const depth = 16;
    const fade = context.createLinearGradient(0, height - depth, 0, height);

    fade.addColorStop(0, 'rgb(0 0 0 / 0)');
    fade.addColorStop(1, 'rgb(0 0 0)');

    context.save();
    context.globalCompositeOperation = 'destination-out';
    context.fillStyle = fade;
    context.fillRect(0, height - depth, width, depth);
    context.restore();
}
