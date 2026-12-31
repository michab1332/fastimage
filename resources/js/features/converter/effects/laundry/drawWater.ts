import { random } from '../easing';

type Drop = { x: number; y: number; radius: number; angle: number };

const outline = 'rgb(20 62 92)';

export function drawDrop(
    context: CanvasRenderingContext2D,
    { x, y, radius, angle }: Drop,
) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = 'rgb(120 208 245)';
    context.strokeStyle = outline;
    context.lineWidth = Math.max(radius * 0.22, 1);
    context.beginPath();
    context.moveTo(0, -radius * 2.1);
    context.quadraticCurveTo(radius * 1.1, -radius * 0.5, radius, 0);
    context.arc(0, 0, radius, 0, Math.PI);
    context.quadraticCurveTo(-radius * 1.1, -radius * 0.5, 0, -radius * 2.1);
    context.fill();
    context.stroke();
    context.restore();
}

/** Soap bubbles that rise from the tub, grow and pop. */
export function drawBubbles(
    context: CanvasRenderingContext2D,
    { x, y, size }: { x: number; y: number; size: number },
    time: number,
    strength: number,
) {
    context.save();

    for (let bubble = 0; bubble < 16; bubble++) {
        const lasts = 1 + random(bubble) * 0.9;
        const age = (time + random(bubble + 0.3) * lasts) % lasts;
        const t = age / lasts;
        const radius =
            size *
            (0.018 + random(bubble + 0.6) * 0.035) *
            Math.min(t * 5, 1) *
            strength;

        if (radius < 1) {
            continue;
        }

        // They rise at the sides, so that the face stays visible.
        const side = bubble % 2 === 0 ? -1 : 1;
        const place = {
            x:
                x +
                side * (0.29 + random(bubble + 0.8) * 0.2) * size +
                Math.sin(age * 5 + bubble) * size * 0.03,
            y: y - t * size * (0.35 + random(bubble + 0.1) * 0.5),
        };

        context.fillStyle = 'rgb(214 242 255 / 0.55)';
        context.strokeStyle = outline;
        context.lineWidth = Math.max(size * 0.006, 1);
        context.beginPath();
        context.arc(place.x, place.y, radius, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = 'white';
        context.beginPath();
        context.arc(
            place.x - radius * 0.35,
            place.y - radius * 0.35,
            radius * 0.24,
            0,
            Math.PI * 2,
        );
        context.fill();
    }

    context.restore();
}

/** A clean photo sparkles, as in a commercial. */
export function drawSparkle(
    context: CanvasRenderingContext2D,
    { x, y, radius }: { x: number; y: number; radius: number },
) {
    if (radius < 1) {
        return;
    }

    context.save();
    context.translate(x, y);
    context.fillStyle = 'white';
    context.strokeStyle = outline;
    context.lineWidth = Math.max(radius * 0.09, 1);
    context.beginPath();

    for (let tip = 0; tip < 8; tip++) {
        const angle = (tip / 8) * Math.PI * 2;
        const length = tip % 2 === 0 ? radius : radius * 0.22;

        context.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
    }

    context.closePath();
    context.stroke();
    context.fill();
    context.restore();
}
