import { drawBar } from '../bar';
import { between, ease, easeOut, easeOutBack } from '../easing';
import type { ConversionEffect, Scene } from '../types';
import { drawCamera } from './drawCamera';

type Print = {
    /** Middle of the picture, without its frame. */
    x: number;
    y: number;
    angle: number;
    /** Size of the picture, where 1 is the size of the photo on the stage. */
    scale: number;
    /** Width of the white frame, from 0 to 1. */
    frame: number;
    /** How much of the new photo has appeared, from 0 to 1. */
    developed: number;
};

const printScale = 0.62;
/** Moments of the first phase, in seconds. */
const flashAt = 0.62;
const ejectStart = 1.3;
const ejectEnd = 2.3;

/**
 * An instant camera takes a picture of the photo and ejects a blank print. It
 * is shaken until the result is ready, and then the new photo develops on it.
 */
export class PolaroidEffect implements ConversionEffect {
    readonly durations = { destroy: 2.9, hold: 1, rebuild: 2.3 };

    /** Seconds the print has been shaken for. */
    private shaken = 0;

    start() {}

    update({ phase }: Scene, seconds: number) {
        if (phase !== 'destroy') {
            this.shaken += seconds;
        }
    }

    draw(scene: Scene) {
        const { context, rect, phase, elapsed, progress } = scene;

        drawBar(context, rect);

        if (phase === 'destroy') {
            this.drawShot(scene, elapsed);

            return;
        }

        const settling =
            phase === 'rebuild' ? ease(between(progress, 0.5, 0.86)) : 0;
        const calm =
            phase === 'rebuild' ? 1 - ease(between(progress, 0.05, 0.5)) : 1;
        // It swings from its top edge, like a print held between two fingers.
        const swing =
            Math.sin(this.shaken * 14) *
            0.13 *
            calm *
            Math.min(this.shaken * 4, 1);
        const reach = rect.height * printScale * 0.55;

        drawPrint(scene, {
            x: rect.x + rect.width / 2 - Math.sin(swing) * reach,
            y: rect.y + rect.height / 2 - (1 - Math.cos(swing)) * reach,
            angle: swing,
            scale: printScale + (1 - printScale) * settling,
            frame: 1 - settling,
            developed: phase === 'rebuild' ? between(progress, 0.06, 0.58) : 0,
        });
    }

    dispose() {}

    private drawShot(scene: Scene, elapsed: number) {
        const { context, width, height, rect, photo } = scene;
        const middle = { x: width / 2, y: rect.y + rect.height / 2 };
        const border = frameWidth(scene);
        const print = {
            width: rect.width * printScale + border * 2,
            height: rect.height * printScale + border * 4.2,
        };
        const cameraWidth = Math.max(print.width * 1.2, 120);
        const camera = {
            width: cameraWidth,
            height: Math.min(cameraWidth * 0.68, height * 0.32),
        };

        if (elapsed < flashAt + 0.5) {
            context.save();
            context.globalAlpha = 1 - between(elapsed, flashAt, flashAt + 0.45);
            context.drawImage(photo, rect.x, rect.y, rect.width, rect.height);
            context.restore();
        }

        // Down in front of the photo, then up to make room for the print.
        const hidden = -camera.height;
        const raised = camera.height / 2 + 14;
        const arriving = easeOutBack(between(elapsed, 0, 0.42));
        const rising = ease(between(elapsed, 0.92, ejectStart));
        const leaving = ease(
            between(elapsed, ejectEnd, this.durations.destroy),
        );
        const cameraY =
            hidden +
            (middle.y - hidden) * arriving +
            (raised - middle.y) * rising +
            (hidden - raised) * leaving;
        const slot = cameraY + camera.height / 2 - 6;

        if (elapsed >= ejectStart) {
            // The motor pushes the print out with a slight stutter.
            const motor = between(elapsed, ejectStart, ejectEnd);
            const out = motor + Math.sin(motor * 40) * 0.008 * (1 - motor);
            const above = border;
            const ejected = raised + camera.height / 2 - 6 + print.height * out;
            const pictureY =
                ejected - print.height + above + (rect.height * printScale) / 2;

            context.save();

            if (leaving === 0) {
                context.beginPath();
                context.rect(0, slot, width, height);
                context.clip();
            }

            drawPrint(scene, {
                x: middle.x,
                y: pictureY + (middle.y - pictureY) * leaving,
                angle: 0,
                scale: printScale,
                frame: 1,
                developed: 0,
            });
            context.restore();
        }

        drawCamera(context, middle.x, cameraY, camera);
        drawFlash(scene, elapsed - flashAt);
    }
}

function frameWidth({ rect }: Scene): number {
    return Math.min(Math.max(Math.min(rect.width, rect.height) * 0.055, 6), 24);
}

/** Fades out right at the edges of the stage, so that it is never cut. */
function drawFlash({ context, width, height }: Scene, seconds: number) {
    if (seconds < 0 || seconds > 0.7) {
        return;
    }

    const strength = Math.exp(-seconds * 6);
    const light = context.createRadialGradient(0, 0, 0, 0, 0, 1);

    light.addColorStop(0, `rgb(255 255 255 / ${strength})`);
    light.addColorStop(0.5, `rgb(255 255 255 / ${strength * 0.75})`);
    light.addColorStop(1, 'rgb(255 255 255 / 0)');

    context.save();
    context.translate(width / 2, height / 2);
    context.scale(width / 2, height / 2);
    context.fillStyle = light;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
}

function drawPrint(scene: Scene, print: Print) {
    const { context, rect, result, photo } = scene;
    const width = rect.width * print.scale;
    const height = rect.height * print.scale;
    const border = frameWidth(scene) * print.frame;

    context.save();
    context.translate(print.x, print.y);
    context.rotate(print.angle);

    if (print.frame > 0) {
        context.save();
        context.globalAlpha = Math.min(print.frame * 3, 1);
        context.shadowColor = 'rgb(0 0 0 / 0.35)';
        context.shadowBlur = 22;
        context.shadowOffsetY = 8;
        context.fillStyle = '#fbf9f3';
        context.beginPath();
        context.roundRect(
            -width / 2 - border,
            -height / 2 - border,
            width + border * 2,
            height + border * 4.2,
            3,
        );
        context.fill();
        context.restore();
    }

    drawEmulsion(context, width, height, 1 - easeOut(print.developed));

    if (print.developed > 0) {
        context.globalAlpha = ease(print.developed);
        context.drawImage(
            result ?? photo,
            -width / 2,
            -height / 2,
            width,
            height,
        );
        // Colours come out warm and pale at first.
        context.globalAlpha = (1 - print.developed) * 0.5;
        context.fillStyle = '#c98f52';
        context.fillRect(-width / 2, -height / 2, width, height);
    }

    context.restore();
}

/** The dark, glossy layer of a print that has not developed yet. */
function drawEmulsion(
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
    strength: number,
) {
    if (strength <= 0) {
        return;
    }

    const color = context.createLinearGradient(
        -width / 2,
        -height / 2,
        width / 2,
        height / 2,
    );

    color.addColorStop(0, '#5d6b66');
    color.addColorStop(0.45, '#3b4644');
    color.addColorStop(0.5, '#6f7d77');
    color.addColorStop(0.62, '#3f4a47');
    color.addColorStop(1, '#2c3433');

    context.save();
    context.globalAlpha = strength;
    context.fillStyle = color;
    context.fillRect(-width / 2, -height / 2, width, height);
    context.restore();
}
