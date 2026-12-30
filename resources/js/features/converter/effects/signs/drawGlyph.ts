import { clamp } from '../easing';
import type { Point } from '../glass/shatter';

/** Lines of a sign, drawn one after another inside a circle of radius 1. */
export type Glyph = Point[][];

const line = (...numbers: number[]): Point[] =>
    Array.from({ length: numbers.length / 2 }, (_, index) => ({
        x: numbers[index * 2] ?? 0,
        y: numbers[index * 2 + 1] ?? 0,
    }));

function arc(from: number, to: number, radius: number): Point[] {
    return Array.from({ length: 81 }, (_, index) => {
        const angle = (from + ((to - from) * index) / 80) * Math.PI * 2;

        return { x: Math.sin(angle) * radius, y: -Math.cos(angle) * radius };
    });
}

const ring = [arc(0, 1, 0.94), arc(1, 0, 0.8)];

export const glyphs = {
    shield: [
        ...ring,
        line(0, -0.8, 0.52, -0.18, 0, 0.8, -0.52, -0.18, 0, -0.8),
        line(-0.8, 0, -0.24, 0, 0, 0.3, 0.24, 0, 0.8, 0),
        line(0, -0.42, 0, 0.02),
    ],
    blast: [
        ...ring,
        line(-0.66, 0.44, 0, -0.8, 0.66, 0.44),
        line(-0.4, 0.5, 0, -0.26, 0.4, 0.5),
        line(-0.17, 0.52, 0, 0.18, 0.17, 0.52),
        line(-0.44, 0.67, 0.44, 0.67),
    ],
    trap: [
        ...ring,
        line(-0.5, -0.62, 0.5, -0.62, -0.5, 0.62, 0.5, 0.62, -0.5, -0.62),
        line(-0.78, -0.16, -0.36, 0, -0.78, 0.16),
        line(0.78, -0.16, 0.36, 0, 0.78, 0.16),
    ],
    melt: [
        ...ring,
        line(-0.69, 0.4, 0, -0.8, 0.69, 0.4, -0.69, 0.4),
        line(-0.24, 0.4, -0.3, 0.12, -0.12, 0, -0.1, -0.2, 0.02, -0.44),
        line(0.02, -0.44, 0.06, -0.16, 0.24, -0.02, 0.3, 0.2, 0.24, 0.4),
        line(-0.07, 0.4, 0.02, 0.1, 0.09, 0.4),
    ],
    charm: [
        ...ring,
        line(-0.69, -0.4, 0, 0.8, 0.69, -0.4, -0.69, -0.4),
        arc(-0.36, 0.36, 0.3),
        line(0, 0.8, 0, 0.02),
    ],
} satisfies Record<string, Glyph>;

const lengthOf = (points: Point[]) =>
    points.reduce((sum, point, index) => {
        const previous = points[index - 1] ?? point;

        return sum + Math.hypot(point.x - previous.x, point.y - previous.y);
    }, 0);

type Look = {
    center: Point;
    radius: number;
    /** How much of the sign has been drawn, from 0 to 1. */
    drawn: number;
    strength: number;
    /** Red, green and blue: '255 190 60'. */
    color: string;
};

export function drawGlyph(
    context: CanvasRenderingContext2D,
    glyph: Glyph,
    { center, radius, drawn, strength, color }: Look,
) {
    if (drawn <= 0 || strength <= 0) {
        return;
    }

    context.save();
    context.translate(center.x, center.y);
    context.scale(radius, radius);
    context.globalCompositeOperation = 'lighter';
    context.lineJoin = 'round';
    context.lineCap = 'round';

    const glow = context.createRadialGradient(0, 0, 0, 0, 0, 1.5);

    glow.addColorStop(0, `rgb(${color} / ${0.34 * strength * drawn})`);
    glow.addColorStop(1, `rgb(${color} / 0)`);
    context.fillStyle = glow;
    context.fillRect(-1.5, -1.5, 3, 3);

    for (const [index, points] of glyph.entries()) {
        const length = lengthOf(points);
        // Each line starts before the previous one is finished.
        const part = clamp((drawn * (glyph.length + 1) - index) / 2);

        if (part === 0) {
            continue;
        }

        context.beginPath();
        points.forEach(({ x, y }) => context.lineTo(x, y));
        context.setLineDash([length * part, length * 2]);

        for (const [width, alpha] of [
            [0.28, 0.05],
            [0.21, 0.06],
            [0.15, 0.09],
            [0.1, 0.14],
            [0.06, 0.4],
            [0.035, 0.9],
        ] as const) {
            context.lineWidth = width;
            context.strokeStyle = `rgb(${color} / ${alpha * strength})`;
            context.stroke();
        }

        context.lineWidth = 0.013;
        context.strokeStyle = `rgb(255 255 255 / ${strength})`;
        context.stroke();
    }

    context.restore();
}
