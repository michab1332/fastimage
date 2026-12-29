/** A small red crab seen from above. `step` moves its legs. */
export function drawCrab(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    step: number,
) {
    context.save();
    context.translate(x, y);
    context.scale(size, size);

    context.fillStyle = 'rgb(70 45 20 / 0.3)';
    context.beginPath();
    context.ellipse(0.08, 0.2, 1.05, 0.62, 0, 0, Math.PI * 2);
    context.fill();

    context.strokeStyle = '#b8321f';
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = 0.16;

    for (const side of [-1, 1]) {
        for (let leg = 0; leg < 3; leg++) {
            const swing = Math.sin(step + leg * 2.1 + side) * 0.17;
            const root = -0.1 + leg * 0.24;

            context.beginPath();
            context.moveTo(side * 0.6, root);
            context.lineTo(side * 1.12, root - 0.16 + swing);
            context.lineTo(side * 1.38, root + 0.26 + swing);
            context.stroke();
        }

        // Claws, which it snaps while walking.
        const snap = 0.35 + Math.abs(Math.sin(step * 0.35)) * 0.5;

        context.beginPath();
        context.moveTo(side * 0.55, -0.3);
        context.lineTo(side * 0.95, -0.72);
        context.stroke();
        context.fillStyle = '#e0492f';
        context.beginPath();
        context.moveTo(side * 0.95, -0.95);
        context.arc(
            side * 0.95,
            -0.95,
            0.34,
            -Math.PI / 2 + snap,
            -Math.PI / 2 - snap + Math.PI * 2,
        );
        context.fill();
    }

    context.fillStyle = '#e0492f';
    context.beginPath();
    context.ellipse(0, 0, 0.82, 0.58, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgb(255 190 150 / 0.55)';
    context.beginPath();
    context.ellipse(-0.18, -0.2, 0.4, 0.16, -0.2, 0, Math.PI * 2);
    context.fill();

    for (const side of [-1, 1]) {
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(side * 0.24, -0.62, 0.19, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#1d1410';
        context.beginPath();
        context.arc(side * 0.24 + 0.05, -0.64, 0.1, 0, Math.PI * 2);
        context.fill();
    }

    context.restore();
}
