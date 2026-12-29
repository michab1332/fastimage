/** A cow about 2 long, with its middle at zero. It kicks its legs in the air. */
export function drawCow(context: CanvasRenderingContext2D, clock: number) {
    context.lineCap = 'round';
    context.lineJoin = 'round';

    context.strokeStyle = '#ece7dc';
    context.lineWidth = 0.17;

    for (const [index, x] of [-0.48, -0.28, 0.4, 0.6].entries()) {
        const kick = Math.sin(clock * 9 + index * 1.9) * 0.2;

        context.beginPath();
        context.moveTo(x, 0.25);
        context.lineTo(x + kick, 0.78);
        context.stroke();
        context.fillStyle = '#2a2320';
        context.beginPath();
        context.arc(x + kick, 0.82, 0.1, 0, Math.PI * 2);
        context.fill();
    }

    // Tail.
    context.strokeStyle = '#ece7dc';
    context.lineWidth = 0.07;
    context.beginPath();
    context.moveTo(0.74, -0.2);
    context.quadraticCurveTo(
        1.05,
        -0.3 + Math.sin(clock * 7) * 0.25,
        1.08,
        0.15 + Math.sin(clock * 7) * 0.2,
    );
    context.stroke();

    context.fillStyle = '#f2a6a6';
    context.beginPath();
    context.ellipse(0.28, 0.36, 0.2, 0.14, 0, 0, Math.PI * 2);
    context.fill();

    context.save();
    context.fillStyle = '#fbf8f0';
    context.beginPath();
    context.roundRect(-0.72, -0.4, 1.5, 0.78, 0.34);
    context.fill();
    context.clip();
    context.fillStyle = '#2a2320';

    for (const [x, y, width, height, angle] of [
        [-0.3, -0.26, 0.26, 0.2, 0.4],
        [0.3, -0.05, 0.28, 0.24, -0.3],
        [0.72, -0.34, 0.2, 0.2, 0],
        [-0.55, 0.3, 0.2, 0.14, 0.2],
    ] as const) {
        context.beginPath();
        context.ellipse(x, y, width, height, angle, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
    drawHead(context);
}

function drawHead(context: CanvasRenderingContext2D) {
    context.save();
    context.translate(-0.92, -0.36);
    context.rotate(-0.15);

    context.strokeStyle = '#d9c79c';
    context.lineWidth = 0.08;

    for (const side of [-1, 1]) {
        context.beginPath();
        context.moveTo(side * 0.13, -0.24);
        context.quadraticCurveTo(side * 0.27, -0.32, side * 0.24, -0.46);
        context.stroke();
        context.fillStyle = '#2a2320';
        context.beginPath();
        context.ellipse(
            side * 0.34,
            -0.14,
            0.15,
            0.075,
            side * 0.35,
            0,
            Math.PI * 2,
        );
        context.fill();
    }

    context.fillStyle = '#fbf8f0';
    context.beginPath();
    context.roundRect(-0.24, -0.3, 0.48, 0.62, 0.2);
    context.fill();
    context.fillStyle = '#f2a6a6';
    context.beginPath();
    context.ellipse(0, 0.24, 0.27, 0.17, 0, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = '#2a2320';

    for (const side of [-1, 1]) {
        context.beginPath();
        context.ellipse(side * 0.1, 0.24, 0.035, 0.05, 0, 0, Math.PI * 2);
        context.fill();
        // Wide open eyes, as it did not expect to fly.
        context.save();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(side * 0.12, -0.09, 0.095, 0, Math.PI * 2);
        context.fill();
        context.restore();
        context.beginPath();
        context.arc(side * 0.12, -0.075, 0.045, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
}
