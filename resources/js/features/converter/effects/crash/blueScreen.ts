import type { Rect } from '../types';

type Content = { description: string; progress: string; code: string };
type Line = { text: string; size: number; gap: number };

const font = (size: number) =>
    `${size}px 'Segoe UI', system-ui, -apple-system, sans-serif`;

export function drawBlueScreen(
    context: CanvasRenderingContext2D,
    screen: Rect,
    content: Content,
) {
    const { x, y, width, height } = screen;

    context.save();
    context.fillStyle = '#0a5fd0';
    context.fillRect(x, y, width, height);
    context.beginPath();
    context.rect(x, y, width, height);
    context.clip();
    context.fillStyle = '#fff';
    context.textBaseline = 'top';

    const { lines, padding, total } = fitText(context, screen, content);
    let top = y + (height - total) / 2;

    for (const { text, size, gap } of lines) {
        context.font = font(size);
        context.fillText(text, x + padding, top);
        top += size * 1.35 + gap;
    }

    context.restore();
}

/** Picks the largest text size at which everything fits on the screen. */
function fitText(
    context: CanvasRenderingContext2D,
    { width, height }: Rect,
    { description, progress, code }: Content,
) {
    for (let size = Math.min(width / 22, 21); ; size -= 0.5) {
        const padding = size * 1.8;
        const wrap = (text: string, textSize: number, gap: number): Line[] => {
            context.font = font(textSize);

            const rows = wrapText(context, text, width - padding * 2);

            return rows.map((row, index) => ({
                text: row,
                size: textSize,
                gap: index === rows.length - 1 ? gap : 0,
            }));
        };
        const lines = [
            { text: ':(', size: size * 4.4, gap: size * 0.6 },
            ...wrap(description, size, size),
            ...wrap(progress, size, size * 1.2),
            ...wrap(code, size * 0.68, 0),
        ];
        const total = lines.reduce(
            (sum, line) => sum + line.size * 1.35 + line.gap,
            0,
        );

        if (total <= height - padding || size <= 6) {
            return { lines, padding, total };
        }
    }
}

function wrapText(
    context: CanvasRenderingContext2D,
    text: string,
    width: number,
): string[] {
    const lines: string[] = [];
    let line = '';

    for (const word of text.split(' ')) {
        const longer = line ? `${line} ${word}` : word;

        if (line && context.measureText(longer).width > width) {
            lines.push(line);
            line = word;
        } else {
            line = longer;
        }
    }

    return [...lines, line];
}

/** Dots chasing each other in a circle on a black screen. */
export function drawRestart(
    context: CanvasRenderingContext2D,
    { x, y, width, height }: Rect,
    seconds: number,
) {
    context.fillStyle = '#000';
    context.fillRect(x, y, width, height);
    context.fillStyle = '#fff';

    const radius = Math.min(width, height, 300) * 0.09;

    for (let dot = 0; dot < 5; dot++) {
        const turn = seconds * 1.1 - dot * 0.075;
        // They slow down at the top and bunch up there.
        const angle = turn * Math.PI * 2 + Math.sin(turn * Math.PI * 2) * 0.7;

        context.beginPath();
        context.arc(
            x + width / 2 + Math.sin(angle) * radius,
            y + height / 2 - Math.cos(angle) * radius,
            radius * 0.13,
            0,
            Math.PI * 2,
        );
        context.fill();
    }
}
