type Hand = {
    x: number;
    y: number;
    /** Height of the figure. */
    size: number;
    angle: number;
    colors: [skin: string, outline: string];
};

/** Three fingers that reach over an edge; they point down at an angle of 0. */
export function drawFingers(
    context: CanvasRenderingContext2D,
    { x, y, size, angle, colors: [skin, outline] }: Hand,
) {
    const thickness = size * 0.052;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineCap = 'round';

    for (const [color, width] of [
        [outline, thickness + size * 0.015],
        [skin, thickness],
    ] as const) {
        context.strokeStyle = color;
        context.lineWidth = width;

        for (const finger of [-1, 0, 1]) {
            context.beginPath();
            context.moveTo(finger * size * 0.055, -size * 0.015);
            context.lineTo(
                finger * size * 0.06,
                size * (finger === 0 ? 0.06 : 0.045),
            );
            context.stroke();
        }
    }

    context.restore();
}
