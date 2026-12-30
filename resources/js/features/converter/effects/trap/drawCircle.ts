import { random } from '../easing';
import { drawGlyph, glyphs } from '../signs/drawGlyph';

const size = 1024;
const color = '255 255 255';
const runeCount = 24;

/** The circle on the floor, white on a transparent background. */
export function drawCircle(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');

    canvas.width = size;
    canvas.height = size;

    const context = canvas.getContext('2d');

    if (!context) {
        return canvas;
    }

    context.scale(size / 2, size / 2);
    context.translate(1, 1);
    drawGlyph(context, glyphs.trap, {
        center: { x: 0, y: 0 },
        radius: 0.6,
        drawn: 1,
        strength: 0.7,
        color,
    });
    context.lineCap = 'round';
    context.strokeStyle = `rgb(${color})`;

    for (const [radius, width] of [
        [0.955, 0.012],
        [0.925, 0.006],
        [0.665, 0.01],
    ] as const) {
        context.lineWidth = width;
        context.beginPath();
        context.arc(0, 0, radius, 0, Math.PI * 2);
        context.stroke();
    }

    context.lineWidth = 0.014;

    for (let rune = 0; rune < runeCount; rune++) {
        context.save();
        context.rotate((rune / runeCount) * Math.PI * 2);
        context.translate(0, -0.8);
        drawRune(context, rune);
        context.restore();
    }

    return canvas;
}

/** A stem with a few random twigs. */
function drawRune(context: CanvasRenderingContext2D, seed: number) {
    context.beginPath();
    context.moveTo(0, -0.075);
    context.lineTo(0, 0.075);

    for (let twig = 0; twig < 3; twig++) {
        const side = random(seed * 3 + twig) < 0.5 ? -1 : 1;
        const from = -0.07 + twig * 0.05;
        const slope = random(seed * 7 + twig + 0.4) < 0.5 ? -0.035 : 0.04;

        if (random(seed * 5 + twig + 0.2) < 0.75) {
            context.moveTo(0, from);
            context.lineTo(side * 0.045, from + slope);
        }
    }

    context.stroke();
}
