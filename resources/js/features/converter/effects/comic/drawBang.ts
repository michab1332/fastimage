type Place = { x: number; y: number; radius: number; angle: number };

const spikes = 15;
const ink = '#120d1a';

/** Draws a word in a spiky cloud, the way comics show a loud noise. */
export function drawBang(
    context: CanvasRenderingContext2D,
    word: string,
    { x, y, radius, angle }: Place,
) {
    if (radius < 1) {
        return;
    }

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineJoin = 'round';

    tracePoints(context, radius);
    context.fillStyle = '#f5198a';
    context.strokeStyle = ink;
    context.lineWidth = radius * 0.07;
    context.stroke();
    context.fill();

    tracePoints(context, radius * 0.8);
    context.fillStyle = '#fffbea';
    context.fill();

    context.font = `900 ${radius * 0.62}px Impact, 'Arial Black', sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = radius * 0.1;

    // The thick outline is printed a little lower, like a shadow.
    context.strokeText(word, radius * 0.03, radius * 0.07, radius * 1.3);
    context.fillStyle = '#ffd60a';
    context.fillText(word, 0, radius * 0.03, radius * 1.3);
    context.restore();
}

function tracePoints(context: CanvasRenderingContext2D, radius: number) {
    context.beginPath();

    for (let point = 0; point < spikes * 2; point++) {
        const angle = (point / spikes) * Math.PI;
        const isTip = point % 2 === 0;
        const length = isTip ? 0.86 + 0.14 * Math.sin(point * 2.4) : 0.66;

        // Wider than tall, to leave room for the word.
        context.lineTo(
            Math.cos(angle) * length * radius * 1.12,
            Math.sin(angle) * length * radius * 0.86,
        );
    }

    context.closePath();
}
