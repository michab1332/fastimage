export type Eye = {
    x: number;
    y: number;
    radius: number;
    /** 1 when it is seen from the front, 0 from the side. */
    width: number;
    /** How far the lids are apart, from 0 to 1. */
    open: number;
    /** 0 for a pupil, 1 for a spiral. */
    charmed: number;
    /** Where the pupil looks, from -1 to 1. */
    look: { x: number; y: number };
    spin: number;
};

const ink = 'rgb(14 32 24)';

export function drawEye(
    context: CanvasRenderingContext2D,
    { x, y, radius, width, open, charmed, look, spin }: Eye,
) {
    if (radius < 0.5 || width < 0.03) {
        return;
    }

    context.save();
    context.translate(x, y);
    context.scale(radius * width, radius);
    context.lineCap = 'round';

    const outline = 0.11;
    const lid = new Path2D();

    // A closed eye is only a curved line.
    lid.moveTo(-1, 0);
    lid.bezierCurveTo(
        -0.75,
        -1.3 * open + 0.3 * (1 - open),
        0.75,
        -1.3 * open + 0.3 * (1 - open),
        1,
        0,
    );
    lid.bezierCurveTo(
        0.75,
        1.3 * open + 0.3 * (1 - open),
        -0.75,
        1.3 * open + 0.3 * (1 - open),
        -1,
        0,
    );

    context.save();
    context.clip(lid);
    context.fillStyle = 'rgb(250 255 250)';
    context.fillRect(-1, -1.2, 2, 2.4);

    if (charmed < 1) {
        context.globalAlpha = 1 - charmed;
        context.fillStyle = ink;
        context.beginPath();
        context.arc(look.x * 0.42, look.y * 0.36, 0.44, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'white';
        context.beginPath();
        context.arc(
            look.x * 0.42 - 0.15,
            look.y * 0.36 - 0.17,
            0.13,
            0,
            Math.PI * 2,
        );
        context.fill();
    }

    if (charmed > 0) {
        context.globalAlpha = charmed;
        context.strokeStyle = 'rgb(18 116 66)';
        context.lineWidth = 0.13;
        context.beginPath();

        for (let step = 0; step <= 90; step++) {
            const angle = (step / 90) * Math.PI * 6 - spin;
            const distance = (step / 90) * 0.95;

            context.lineTo(
                Math.cos(angle) * distance,
                Math.sin(angle) * distance,
            );
        }

        context.stroke();
    }

    context.restore();
    context.strokeStyle = ink;
    context.lineWidth = outline;
    context.stroke(lid);
    context.restore();
}
