type Place = {
    x: number;
    /** The ground. */
    y: number;
    /** Height of the figure. */
    size: number;
    /** How high it is above the ground. */
    lift: number;
};

export function drawShadow(
    context: CanvasRenderingContext2D,
    { x, y, size, lift }: Place,
) {
    const spread = Math.max(1 - (lift / size) * 1.4, 0);

    if (spread < 0.2) {
        return;
    }

    context.save();
    context.fillStyle = 'rgb(19 13 28 / 0.34)';
    context.beginPath();
    context.ellipse(
        x,
        y + size * 0.02,
        size * 0.42 * spread,
        size * 0.035,
        0,
        0,
        Math.PI * 2,
    );
    context.fill();
    context.restore();
}
