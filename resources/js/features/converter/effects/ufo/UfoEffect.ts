import { barHeight, barY, drawBar } from '../bar';
import { between, clamp, ease, easeOut, random } from '../easing';
import { drawDarkness } from '../darkness';
import type { ConversionEffect, Rect, Scene } from '../types';
import { drawCow } from './drawCow';
import { drawSaucer } from './drawSaucer';

type Saucer = {
    x: number;
    y: number;
    size: number;
    /** From 0 far away in the sky to 1 above the photo. */
    nearness: number;
};

type Moment = {
    nearness: number;
    night: number;
    /** How far the beam has opened, from 0 to 1. */
    beam: number;
    /** How much of the photo is inside the saucer, from 0 to 1. */
    taken: number;
    /** The photo steps back a little to fit under the saucer. */
    lowered: number;
};

/** While waiting, a cow is taken every so many seconds. */
const cowInterval = 3.4;
const starCount = 34;

/**
 * A flying saucer sucks the photo in with a beam of light. It takes a cow or
 * two until the result is ready, then puts the new photo back and flies away.
 */
export class UfoEffect implements ConversionEffect {
    readonly durations = { destroy: 3.1, hold: 2, rebuild: 3 };

    private clock = 0;
    private waited = 0;

    start() {}

    update({ phase }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase === 'hold') {
            this.waited += seconds;
        }
    }

    draw(scene: Scene) {
        const { context, rect, phase, photo, result, progress } = scene;
        const moment = this.momentOf(scene);
        const saucer = this.placeSaucer(scene, moment);

        drawDarkness(scene, moment.night, '10 14 40');
        this.drawStars(scene, moment.night);
        drawBar(context, rect);
        this.drawBeam(scene, saucer, moment);

        if (phase !== 'destroy') {
            this.drawPassenger(
                scene,
                saucer,
                phase === 'hold' ? 1 : 1 - between(progress, 0, 0.12),
            );
        }

        this.drawTakenPhoto(
            scene,
            saucer,
            phase === 'rebuild' ? (result ?? photo) : photo,
            moment,
        );
        this.drawShip(scene, saucer, moment);
    }

    dispose() {}

    private momentOf({ phase, elapsed, progress }: Scene): Moment {
        switch (phase) {
            case 'destroy':
                return {
                    nearness: easeOut(between(elapsed, 0.1, 0.9)),
                    night: ease(between(elapsed, 0, 0.7)),
                    beam:
                        ease(between(elapsed, 0.85, 1.15)) *
                        (1 - ease(between(elapsed, 2.75, 3))),
                    taken: between(elapsed, 1.15, 2.75),
                    lowered: ease(between(elapsed, 0.3, 1.1)),
                };
            case 'hold':
                return {
                    nearness: 1,
                    night: 1,
                    beam: this.cowBeam,
                    taken: 1,
                    lowered: 1,
                };
            case 'rebuild':
                return {
                    nearness: 1 - ease(between(progress, 0.76, 0.98)),
                    night: 1 - ease(between(progress, 0.74, 0.97)),
                    beam:
                        Math.max(
                            ease(between(progress, 0, 0.1)),
                            this.cowBeam,
                        ) *
                        (1 - ease(between(progress, 0.66, 0.75))),
                    taken: 1 - between(progress, 0.1, 0.66),
                    lowered: 1 - ease(between(progress, 0.7, 0.92)),
                };
        }
    }

    private get cowTime(): number {
        return this.waited % cowInterval;
    }

    private get cowBeam(): number {
        const time = this.cowTime;

        return ease(between(time, 0, 0.3)) * (1 - ease(between(time, 1.7, 2)));
    }

    private placeSaucer(scene: Scene, { nearness }: Moment): Saucer {
        const { width, height, phase } = scene;
        const size = saucerSize(scene);
        const away = 1 - nearness;
        const rumble = phase === 'hold' ? Math.sin(this.clock * 38) * 0.8 : 0;

        return {
            x:
                width / 2 +
                away * width * 0.34 +
                Math.sin(this.clock * 1.6) * 7 +
                rumble,
            y:
                size * 0.27 +
                away * height * 0.04 -
                Math.sin(away * Math.PI) * size * 0.08 +
                Math.sin(this.clock * 2.3) * 4,
            size: size * nearness,
            nearness,
        };
    }

    private drawStars({ context, width, height }: Scene, night: number) {
        context.save();
        context.fillStyle = '#ffffff';

        for (let star = 1; star <= starCount; star++) {
            const angle = random(star) * Math.PI * 2;
            const distance = Math.sqrt(random(star + 0.3)) * 0.42;
            const twinkle = 0.55 + Math.sin(this.clock * 2 + star * 2) * 0.35;

            context.globalAlpha = night * twinkle;
            context.beginPath();
            context.arc(
                width * (0.5 + Math.cos(angle) * distance),
                height * (0.5 + Math.sin(angle) * distance),
                0.7 + random(star + 0.6) * 1.1,
                0,
                Math.PI * 2,
            );
            context.fill();
        }

        context.restore();
    }

    private drawBeam(
        { context, rect }: Scene,
        { x, y, size }: Saucer,
        { beam }: Moment,
    ) {
        if (beam === 0) {
            return;
        }

        const top = y + size * 0.1;
        const ground = barY(rect, 0) - barHeight / 2;
        const bottom = top + (ground - top) * beam;
        const narrow = size * 0.13;
        const wide = Math.max(rect.width * 0.42, size * 0.42);
        const halfWidth = (at: number) =>
            narrow + ((wide - narrow) * (at - top)) / (ground - top);
        const light = context.createLinearGradient(0, top, 0, ground);

        light.addColorStop(0, `rgb(200 255 205 / ${0.75 * beam})`);
        light.addColorStop(1, `rgb(150 255 180 / ${0.22 * beam})`);

        context.save();
        context.beginPath();
        context.moveTo(x - narrow, top);
        context.lineTo(x + narrow, top);
        context.lineTo(x + halfWidth(bottom), bottom);
        context.lineTo(x - halfWidth(bottom), bottom);
        context.closePath();
        context.fillStyle = light;
        context.fill();
        context.clip();

        // Rings of light that climb towards the saucer.
        context.strokeStyle = `rgb(235 255 235 / ${0.4 * beam})`;

        for (let ring = 0; ring < 6; ring++) {
            const climb = 1 - ((ring / 6 + this.clock * 0.55) % 1);
            const at = top + (ground - top) * climb;

            context.lineWidth = 1 + climb * 3;
            context.beginPath();
            context.ellipse(
                x,
                at,
                halfWidth(at),
                halfWidth(at) * 0.13,
                0,
                0,
                Math.PI * 2,
            );
            context.stroke();
        }

        context.restore();
    }

    private drawPassenger(
        { context, rect }: Scene,
        { x, y, size }: Saucer,
        opacity: number,
    ) {
        const risen = ease(between(this.cowTime, 0.25, 1.7));

        if (risen === 0 || risen === 1) {
            return;
        }

        const from = barY(rect, 0) - size * 0.17;
        const to = y + size * 0.1;
        const scale = size * 0.17 * (1 - risen ** 3 * 0.8);

        context.save();
        context.globalAlpha = opacity * clamp(risen * 12);
        context.translate(
            x + Math.sin(risen * 9) * size * 0.05,
            from + (to - from) * risen,
        );
        context.rotate(Math.sin(risen * 5) * 0.5 + risen * 1.4);
        context.scale(scale, scale);
        drawCow(context, this.clock);
        context.restore();
    }

    /** The photo is drawn in thin strips, and the upper ones are pulled in first. */
    private drawTakenPhoto(
        scene: Scene,
        saucer: Saucer,
        image: ImageBitmap,
        { taken, lowered }: Moment,
    ) {
        const { context, rect } = scene;

        if (taken === 1) {
            return;
        }

        const hatch = saucer.y + saucer.size * 0.1;
        const place = lowerPhoto(rect, saucerSize(scene) * 0.37 + 16, lowered);

        if (taken === 0) {
            context.drawImage(
                image,
                place.x,
                place.y,
                place.width,
                place.height,
            );

            return;
        }

        const strips = Math.ceil(place.height / 2.5);
        const middle = place.x + place.width / 2;
        const edges = Array.from({ length: strips + 1 }, (_, index) => {
            const down = index / strips;
            const pulled = ease(
                between(taken, down * 0.45, down * 0.45 + 0.55),
            );
            const from = place.y + down * place.height;

            return {
                x:
                    middle +
                    (saucer.x - middle) * pulled +
                    Math.sin(this.clock * 7 + down * 5) *
                        pulled *
                        (1 - pulled) *
                        26,
                y: from + (hatch - from) * pulled ** 1.6,
                width: place.width + (saucer.size * 0.2 - place.width) * pulled,
            };
        });

        for (let index = 0; index < strips; index++) {
            const top = edges[index];
            const bottom = edges[index + 1];

            if (!top || !bottom || bottom.y - top.y < 0.05) {
                continue;
            }

            context.drawImage(
                image,
                0,
                (index / strips) * image.height,
                image.width,
                image.height / strips,
                top.x - top.width / 2,
                top.y,
                top.width,
                // Overlaps the next strip a little, so that no gaps show.
                bottom.y - top.y + (index === strips - 1 ? 0 : 0.8),
            );
        }
    }

    private drawShip(
        { context }: Scene,
        { x, y, size, nearness }: Saucer,
        { beam }: Moment,
    ) {
        if (nearness === 0) {
            return;
        }

        context.save();
        context.translate(x, y);
        context.rotate(
            Math.sin(this.clock * 1.9) * 0.035 + (1 - nearness) * 0.35,
        );
        context.scale(size, size);
        drawSaucer(context, this.clock, beam);
        context.restore();
    }
}

function saucerSize({ width, height }: Scene): number {
    return Math.min(width * 0.46, height * 0.5, 270);
}

/** Makes the photo smaller, if it has to be, so that its top is below `top`. */
function lowerPhoto(rect: Rect, top: number, amount: number): Rect {
    const bottom = rect.y + rect.height;
    const fitting = Math.min((bottom - top) / rect.height, 1);
    const scale = 1 + (fitting - 1) * amount;
    const width = rect.width * scale;
    const height = rect.height * scale;

    return {
        x: rect.x + (rect.width - width) / 2,
        y: bottom - height,
        width,
        height,
    };
}
