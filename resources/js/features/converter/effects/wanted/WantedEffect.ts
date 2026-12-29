import { barHeight, barY, drawBar } from '../bar';
import { between, clamp, ease } from '../easing';
import type { ConversionEffect, Rect, Scene } from '../types';
import { drawNail, drawStamp, drawTumbleweed } from './drawProps';
import {
    createSepia,
    createSilhouette,
    layOutPoster,
    printPoster,
} from './poster';
import type { Layout } from './poster';

type Prints = {
    layout: Layout;
    blank: HTMLCanvasElement;
    waiting: HTMLCanvasElement;
};

/** A photo in colour and in sepia, and a poster with it. */
type Suspect = {
    photo: ImageBitmap;
    sepia: HTMLCanvasElement;
    poster: HTMLCanvasElement;
};

/** Moments of the first phase, in seconds. */
const nailedAt = 0.95;
const tornAt = 2.1;
/** Moments of the last phase, from 0 to 1. */
const stampedAt = 0.36;
const releasedAt = 0.64;

/**
 * The photo becomes a wanted poster that the wind tears off the wall. Another
 * one looks for somebody unknown until the result is ready and gets caught.
 */
export class WantedEffect implements ConversionEffect {
    readonly durations = { destroy: 3, hold: 1.2, rebuild: 2.8 };

    private prints: Prints | null = null;
    private suspect: Suspect | null = null;
    private caught: Suspect | null = null;
    private clock = 0;
    /** Seconds since the first poster was torn off. */
    private waited = 0;

    start(scene: Scene) {
        const layout = layOutPoster(scene, scene.rect);

        this.prints = {
            layout,
            blank: printPoster(layout),
            waiting: printPoster(layout, createSilhouette(layout)),
        };
        this.suspect = createSuspect(scene.photo, layout);
    }

    update({ phase, elapsed, result }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase !== 'destroy' || elapsed > tornAt) {
            this.waited += seconds;
        }

        if (phase === 'rebuild' && result && this.prints && !this.caught) {
            this.caught = createSuspect(result, this.prints.layout);
        }
    }

    draw(scene: Scene) {
        const { prints, suspect, caught } = this;

        drawBar(scene.context, scene.rect);

        if (!prints || !suspect) {
            return;
        }

        switch (scene.phase) {
            case 'destroy':
                this.drawLosing(scene, prints, suspect);
                break;
            case 'hold':
                this.drawFluttering(scene, prints, prints.waiting, 0.4);
                drawNail(scene.context, ...nailOf(prints));
                break;
            case 'rebuild':
                this.drawCatching(scene, prints, caught ?? suspect);
                break;
        }

        this.drawBush(scene);
    }

    dispose() {}

    private drawLosing(scene: Scene, prints: Prints, suspect: Suspect) {
        const { context, width, height, elapsed } = scene;
        const { paper } = prints.layout;

        if (elapsed < nailedAt) {
            const framed = ease(between(elapsed, 0.05, 0.75));

            drawFramed(scene, prints, suspect, framed);

            return;
        }

        const gone = between(elapsed, tornAt, this.durations.destroy);
        const wind = ease(between(elapsed, nailedAt + 0.2, tornAt));
        const jolt =
            Math.sin((elapsed - nailedAt) * 70) *
            4 *
            Math.exp((nailedAt - elapsed) * 14);

        if (gone > 0) {
            this.drawFluttering(scene, prints, prints.waiting, 0.4 * gone);
        }

        context.save();
        context.translate(
            width / 2 + jolt + gone ** 2 * width * 0.55,
            height / 2 - gone ** 1.6 * height * 0.42,
        );
        context.rotate(gone * 1.1);
        context.scale(Math.cos(gone * 5) * (1 - gone * 0.35), 1 - gone * 0.35);
        context.translate(-width / 2, -height / 2);
        context.globalAlpha = 1 - between(gone, 0.5, 0.95);
        this.drawFluttering(scene, prints, suspect.poster, wind * 1.5);
        context.restore();

        const [nail, size] = nailOf(prints);

        if (gone === 0) {
            const strike = between(elapsed, nailedAt, nailedAt + 0.08);

            drawNail(context, nail, size * (2.4 - strike * 1.4));

            return;
        }

        // The old nail drops while the next poster hangs on its own.
        drawNail(context, nail, size);
        context.save();
        context.globalAlpha = 1 - between(gone, 0.4, 0.7);
        drawNail(
            context,
            {
                x: nail.x - gone * paper.width * 0.5,
                y: nail.y + (gone * 2.6 - 0.45) * gone * paper.height,
            },
            size,
        );
        context.restore();
    }

    private drawCatching(scene: Scene, prints: Prints, suspect: Suspect) {
        const { context, progress } = scene;
        const { picture, paper } = prints.layout;
        const stamped = between(progress, stampedAt - 0.07, stampedAt);
        const sinceStamp = progress - stampedAt;
        const jolt =
            sinceStamp > 0
                ? Math.sin(sinceStamp * 190) * 5 * Math.exp(-sinceStamp * 36)
                : 0;
        const framed = 1 - ease(between(progress, releasedAt, 0.98));

        context.save();
        context.translate(jolt, 0);

        if (progress < releasedAt) {
            const wind = 0.4 * (1 - between(progress, 0.08, stampedAt - 0.08));

            this.drawFluttering(scene, prints, prints.waiting, wind);
            context.save();
            context.globalAlpha = between(progress, 0, 0.18);
            this.drawFluttering(scene, prints, suspect.poster, wind);
            context.restore();
        } else {
            drawFramed(scene, prints, suspect, framed);
        }

        const [nail, size] = nailOf(prints);

        context.globalAlpha =
            1 - between(progress, releasedAt - 0.06, releasedAt);
        drawNail(context, nail, size);
        context.globalAlpha = 1;

        if (stamped > 0) {
            drawStamp(
                context,
                {
                    x: picture.x + picture.width / 2,
                    y: picture.y + picture.height * 0.62,
                },
                paper.width * 0.74 * (2.2 - 1.2 * stamped ** 2),
                stamped * (1 - between(progress, releasedAt, 0.76)),
            );
        }

        context.restore();
    }

    /** Draws a poster in thin strips, which the wind moves the more, the lower they are. */
    private drawFluttering(
        { context }: Scene,
        { layout: { paper } }: Prints,
        poster: HTMLCanvasElement,
        wind: number,
    ) {
        const strips = wind === 0 ? 1 : Math.ceil(paper.height / 3);
        const stripHeight = paper.height / strips;

        for (let strip = 0; strip < strips; strip++) {
            const down = strip / strips;
            const wave = this.clock * 9 - down * 6;
            const strength = wind * down ** 1.3;
            const x =
                paper.x +
                (Math.sin(wave) * 0.03 + 0.03) * strength * paper.width;
            // Lifted paper looks shorter.
            const y =
                paper.y +
                paper.height * (down - strength * down * 0.05) +
                Math.cos(wave) * strength * 3;

            context.drawImage(
                poster,
                0,
                down * poster.height,
                poster.width,
                poster.height / strips,
                x,
                y,
                paper.width,
                stripHeight + (wind === 0 ? 0 : 1),
            );

            const shade = Math.cos(wave) * strength * 0.2;

            if (Math.abs(shade) > 0.01) {
                context.fillStyle =
                    shade > 0
                        ? `rgb(50 28 8 / ${shade})`
                        : `rgb(255 246 220 / ${-shade})`;
                context.fillRect(
                    x + paper.width * 0.02,
                    y,
                    paper.width * 0.96,
                    stripHeight,
                );
            }
        }
    }

    private drawBush({ context, width, rect, phase, progress }: Scene) {
        const position = (this.waited * 0.5) % 1.25;
        const radius = Math.min(26, width * 0.06);

        if (this.waited === 0 || position > 1) {
            return;
        }

        const x = position * width;
        const hop = Math.abs(Math.sin(position * 15)) * radius * 1.1;

        context.save();
        // Appears and disappears before the edges of the stage.
        context.globalAlpha =
            between(position, 0.03, 0.12) *
            (1 - between(position, 0.88, 0.97)) *
            (phase === 'rebuild' ? 1 - between(progress, 0.3, 0.6) : 1);
        drawTumbleweed(
            context,
            { x, y: barY(rect, 0) - barHeight / 2 - radius - hop },
            radius,
            x / radius,
        );
        context.restore();
    }
}

function createSuspect(photo: ImageBitmap, layout: Layout): Suspect {
    const sepia = createSepia(photo, layout);

    return { photo, sepia, poster: printPoster(layout, sepia) };
}

/** Halfway between a photo on the stage and a picture on a poster. */
function drawFramed(
    { context, rect }: Scene,
    { layout, blank }: Prints,
    { photo, sepia }: Suspect,
    framed: number,
) {
    const paper = mixRects(rect, layout.paper, framed);
    const picture = mixRects(rect, layout.picture, framed);

    context.save();
    context.globalAlpha = clamp(framed * 5);
    context.drawImage(blank, paper.x, paper.y, paper.width, paper.height);
    context.globalAlpha = 1;
    context.drawImage(
        photo,
        picture.x,
        picture.y,
        picture.width,
        picture.height,
    );
    context.globalAlpha = framed;
    context.drawImage(
        sepia,
        picture.x,
        picture.y,
        picture.width,
        picture.height,
    );
    context.restore();
}

function nailOf({ layout: { paper } }: Prints) {
    return [
        { x: paper.x + paper.width / 2, y: paper.y + paper.width * 0.032 },
        Math.max(paper.width * 0.017, 4),
    ] as const;
}

function mixRects(from: Rect, to: Rect, t: number): Rect {
    return {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        width: from.width + (to.width - from.width) * t,
        height: from.height + (to.height - from.height) * t,
    };
}
