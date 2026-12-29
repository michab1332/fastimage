export type CameraShape = { width: number; height: number };

/** An instant camera seen from the front, with its slot at the bottom edge. */
export function drawCamera(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    { width, height }: CameraShape,
) {
    const unit = Math.min(width, height * 1.5) / 100;
    const base = height * 0.3;

    context.save();
    context.translate(x, y);

    // Shutter button.
    context.fillStyle = '#e4442f';
    context.beginPath();
    context.roundRect(
        width * 0.32,
        -height / 2 - 4 * unit,
        12 * unit,
        8 * unit,
        2.5 * unit,
    );
    context.fill();

    context.fillStyle = '#f4efe4';
    context.beginPath();
    context.roundRect(-width / 2, -height / 2, width, height, 9 * unit);
    context.fill();

    context.fillStyle = '#d9d1c0';
    context.beginPath();
    context.roundRect(-width / 2, height / 2 - base, width, base, [
        0,
        0,
        9 * unit,
        9 * unit,
    ]);
    context.fill();

    context.fillStyle = '#26221d';
    context.beginPath();
    context.roundRect(
        -width * 0.44,
        height / 2 - 6 * unit,
        width * 0.88,
        4 * unit,
        2 * unit,
    );
    context.fill();

    // Flash and viewfinder.
    drawWindow(context, -width * 0.42, -height * 0.4, 17 * unit, 12 * unit, [
        '#ffffff',
        '#b9c6cf',
    ]);
    drawWindow(
        context,
        width * 0.42 - 12 * unit,
        -height * 0.4,
        12 * unit,
        12 * unit,
        ['#4a4f58', '#17181c'],
    );

    drawLens(context, -height * 0.09, 21 * unit);
    context.restore();
}

function drawWindow(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    [from, to]: [string, string],
) {
    const glass = context.createLinearGradient(x, y, x + width, y + height);

    glass.addColorStop(0, from);
    glass.addColorStop(1, to);
    context.fillStyle = glass;
    context.strokeStyle = '#26221d';
    context.lineWidth = height * 0.12;
    context.beginPath();
    context.roundRect(x, y, width, height, height * 0.2);
    context.fill();
    context.stroke();
}

function drawLens(
    context: CanvasRenderingContext2D,
    y: number,
    radius: number,
) {
    for (const [size, color] of [
        [1, '#26221d'],
        [0.86, '#4b453c'],
        [0.7, '#14141a'],
        [0.5, '#243a5c'],
        [0.3, '#0b0d14'],
    ] as const) {
        context.fillStyle = color;
        context.beginPath();
        context.arc(0, y, radius * size, 0, Math.PI * 2);
        context.fill();
    }

    context.fillStyle = 'rgb(255 255 255 / 0.75)';
    context.beginPath();
    context.arc(
        -radius * 0.25,
        y - radius * 0.28,
        radius * 0.11,
        0,
        Math.PI * 2,
    );
    context.fill();
}
