const colors: Record<string, string> = {
    d: '#23262b',
    g: '#8f99a3',
    w: '#dfe6ea',
    h: '#9a6a3a',
    b: '#5e3d20',
};

const pixels = [
    '..dddddd.....',
    '.dgwwwwgd....',
    '..dddggggdhb.',
    '.....dggghb..',
    '......dghgd..',
    '......hbggwd.',
    '.....hb.dgwd.',
    '....hb..dgwd.',
    '...hb...dgwd.',
    '..hb....dggd.',
    '.hb......dd..',
    'hb...........',
];

/** Distance from the end of the handle to the tip that hits, in pixels. */
const tip = { x: 10, y: -1.5 };

/**
 * Draws a pixelated pickaxe that hits the given point when `raised` is 0 and
 * is drawn back when it is 1.
 */
export function drawPickaxe(
    context: CanvasRenderingContext2D,
    target: { x: number; y: number },
    size: number,
    raised: number,
    isMirrored: boolean,
) {
    const pixel = size / pixels.length;
    const hitAngle = 0.35;
    const cos = Math.cos(hitAngle);
    const sin = Math.sin(hitAngle);

    context.save();
    context.translate(target.x, target.y);
    context.scale(isMirrored ? -pixel : pixel, pixel);
    context.translate(
        -(tip.x * cos - tip.y * sin),
        -(tip.x * sin + tip.y * cos),
    );
    context.rotate(hitAngle - raised * 1.15);

    for (const [row, line] of pixels.entries()) {
        for (const [column, key] of line.split('').entries()) {
            const color = colors[key];

            if (color) {
                context.fillStyle = color;
                // A little larger than a pixel, so that no gaps show when turned.
                context.fillRect(column, row - pixels.length, 1.06, 1.06);
            }
        }
    }

    context.restore();
}
