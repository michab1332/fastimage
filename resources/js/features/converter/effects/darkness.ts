import type { Scene } from './types';

/**
 * A dim surrounding for things that glow; it fades out before the edges of the
 * stage. The color is given as red, green and blue: '5 20 12'.
 */
export function drawDarkness(
    { context, width, height }: Scene,
    strength: number,
    color: string,
) {
    const shade = context.createRadialGradient(0, 0, 0, 0, 0, 1);

    shade.addColorStop(0, `rgb(${color} / ${strength * 0.92})`);
    shade.addColorStop(0.55, `rgb(${color} / ${strength * 0.82})`);
    shade.addColorStop(0.8, `rgb(${color} / ${strength * 0.32})`);
    shade.addColorStop(1, `rgb(${color} / 0)`);

    context.save();
    context.translate(width / 2, height / 2);
    context.scale(width / 2, height / 2);
    context.fillStyle = shade;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
}
