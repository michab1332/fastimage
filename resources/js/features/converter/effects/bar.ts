import type { Rect } from './types';

export const barHeight = 12;
const barOverhang = 16;

/** `lift` is 0 when the bar lies under the photo and 1 at its top edge. */
export function barY(rect: Rect, lift: number): number {
    return rect.y + (rect.height + barHeight) * (1 - lift);
}

export function drawBar(
    context: CanvasRenderingContext2D,
    rect: Rect,
    lift = 0,
    shake = 0,
) {
    context.fillStyle = getComputedStyle(context.canvas).color;
    context.beginPath();
    context.roundRect(
        rect.x - barOverhang + shake,
        barY(rect, lift) - barHeight / 2,
        rect.width + barOverhang * 2,
        barHeight,
        barHeight / 2,
    );
    context.fill();
}
