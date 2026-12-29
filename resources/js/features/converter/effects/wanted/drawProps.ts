import { messages } from '../../messages';
import { random } from '../easing';

type Place = { x: number; y: number };

export function drawNail(
    context: CanvasRenderingContext2D,
    { x, y }: Place,
    size: number,
) {
    context.save();
    context.translate(x, y);
    context.fillStyle = 'rgb(40 24 10 / 0.35)';
    context.beginPath();
    context.arc(size * 0.35, size * 0.5, size, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#4a4d52';
    context.beginPath();
    context.arc(0, 0, size, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#a9b0b6';
    context.beginPath();
    context.arc(-size * 0.25, -size * 0.3, size * 0.4, 0, Math.PI * 2);
    context.fill();
    context.restore();
}

/** A dry bush that the wind rolls along. */
export function drawTumbleweed(
    context: CanvasRenderingContext2D,
    { x, y }: Place,
    radius: number,
    angle: number,
) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineWidth = radius * 0.09;

    for (let twig = 1; twig <= 16; twig++) {
        const shift = random(twig) * Math.PI * 2;
        const width = radius * (0.45 + random(twig + 0.2) * 0.4);

        context.strokeStyle = twig % 2 === 0 ? '#6b4520' : '#a87336';
        context.beginPath();
        context.ellipse(
            Math.cos(shift) * (radius - width),
            Math.sin(shift) * (radius - width),
            width,
            width * (0.45 + random(twig + 0.4) * 0.5),
            random(twig + 0.6) * Math.PI,
            0,
            Math.PI * 1.7,
        );
        context.stroke();
    }

    context.restore();
}

/** `width` is the width of the whole stamp. */
export function drawStamp(
    context: CanvasRenderingContext2D,
    { x, y }: Place,
    width: number,
    opacity: number,
) {
    const height = width * 0.3;

    context.save();
    context.translate(x, y);
    context.rotate(-0.22);
    context.globalAlpha = opacity * 0.92;
    context.strokeStyle = '#c22a1c';
    context.fillStyle = 'rgb(241 221 176 / 0.82)';
    context.lineWidth = width * 0.025;
    context.beginPath();
    context.roundRect(-width / 2, -height / 2, width, height, width * 0.04);
    context.fill();
    context.stroke();

    context.fillStyle = '#c22a1c';
    context.font = `900 ${height * 0.7}px Rockwell, 'Roboto Slab', Georgia, serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(messages.wanted.caught, 0, height * 0.04, width * 0.88);
    context.restore();
}
