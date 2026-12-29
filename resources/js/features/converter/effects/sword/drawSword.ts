import { between, clamp, ease } from '../easing';
import type { Point } from '../glass/shatter';
import type { Scene } from '../types';

/** A flash along a cut: `t` goes from 0 to 1 while it appears and fades. */
export function drawSlash(
    context: CanvasRenderingContext2D,
    { x, y }: Point,
    angle: number,
    length: number,
    t: number,
) {
    if (t <= 0 || t >= 1) {
        return;
    }

    const tip = between(t, 0, 0.22) * 2 - 1;
    const tail = between(t, 0.12, 0.6) * 1.6 - 1;
    const thickness = length * 0.011 * (1 - between(t, 0.2, 1)) ** 1.5;
    const middle = (tip + tail) / 2;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.globalCompositeOperation = 'lighter';

    for (const [color, scale] of [
        ['rgb(90 130 255 / 0.28)', 5],
        ['rgb(170 200 255 / 0.55)', 2.2],
        ['#fff', 1],
    ] as const) {
        const half = thickness * scale;

        context.fillStyle = color;
        context.beginPath();
        context.moveTo((tail * length) / 2, 0);
        context.quadraticCurveTo(
            (middle * length) / 2,
            -half,
            (tip * length) / 2,
            0,
        );
        context.quadraticCurveTo(
            (middle * length) / 2,
            half,
            (tail * length) / 2,
            0,
        );
        context.fill();
    }

    context.restore();
}

/**
 * A strip across the stage with a sword that goes back into its sheath.
 * `shown` opens the strip, `sheathed` is 1 when the guard hits the sheath.
 */
export function drawSheathing(
    context: CanvasRenderingContext2D,
    { width, height }: Scene,
    shown: number,
    sheathed: number,
    glint: number,
) {
    const size = Math.min(width * 0.32, height * 0.3);
    const half = (size / 2) * ease(shown);
    const slant = size * 0.16;

    if (half < 1) {
        return;
    }

    const side = width / 2 - 4;
    const strip = new Path2D();

    strip.moveTo(-side + half * 0.7, -half + slant);
    strip.lineTo(side, -half - slant);
    strip.lineTo(side - half * 0.7, half - slant);
    strip.lineTo(-side, half + slant);
    strip.closePath();

    context.save();
    context.translate(width / 2, height / 2);
    context.save();
    context.clip(strip);

    const back = context.createLinearGradient(0, -size / 2, 0, size / 2);

    back.addColorStop(0, '#3a0610');
    back.addColorStop(0.5, '#a3142a');
    back.addColorStop(1, '#3a0610');
    context.fillStyle = back;
    context.fillRect(-width / 2, -size, width, size * 2);
    context.rotate(-Math.atan2(slant * 2, width));
    drawSpeedLines(context, width, size, sheathed);

    // Everything is measured in the thickness of the sheath.
    const unit = size * 0.24;
    const mouth = { x: -width * 0.06, y: 0 };
    const guard = mouth.x + (1 - sheathed) * width * 0.4;

    drawBlade(context, mouth.x - unit, guard, unit);
    drawHandle(context, guard, width, unit);
    drawSheath(context, mouth.x, width, unit);

    if (glint > 0) {
        drawGlint(
            context,
            { x: mouth.x + unit * 0.2, y: -unit * 0.3 },
            unit * 4,
            glint,
        );
    }

    context.restore();
    context.strokeStyle = '#fff';
    context.lineWidth = 2.5;
    context.stroke(strip);
    context.restore();
}

function drawSpeedLines(
    context: CanvasRenderingContext2D,
    width: number,
    size: number,
    moved: number,
) {
    context.fillStyle = 'rgb(255 190 190 / 0.13)';

    for (let line = 0; line < 16; line++) {
        const y = ((line * 0.618) % 1) * size * 1.3 - size * 0.65;
        const length = width * (0.25 + ((line * 0.37) % 1) * 0.5);
        const x =
            width * 0.8 -
            ((((line * 0.43) % 1) + moved * 1.4) % 1) * width * 1.9;

        context.fillRect(x, y, length, 1 + (line % 3));
    }
}

function drawBlade(
    context: CanvasRenderingContext2D,
    from: number,
    to: number,
    unit: number,
) {
    const steel = context.createLinearGradient(0, -unit * 0.4, 0, unit * 0.36);

    steel.addColorStop(0, '#5d6675');
    steel.addColorStop(0.3, '#aab4c4');
    steel.addColorStop(0.34, '#e8eef6');
    steel.addColorStop(0.6, '#9aa5b7');
    steel.addColorStop(1, '#dfe7f1');
    context.fillStyle = steel;
    context.fillRect(from, -unit * 0.4, to - from, unit * 0.76);

    // The wavy line where the edge was hardened.
    context.fillStyle = 'rgb(255 255 255 / 0.85)';
    context.beginPath();
    context.moveTo(to, unit * 0.36);

    for (let x = to; x > from; x -= unit * 0.12) {
        const wave = Math.sin(((to - x) / unit) * 3.1) * 0.05;

        context.lineTo(
            x,
            unit * (0.13 + wave + Math.sin(((to - x) / unit) * 7) * 0.02),
        );
    }

    context.lineTo(from, unit * 0.36);
    context.fill();

    // The brass collar in front of the guard.
    context.fillStyle = '#d9a441';
    context.fillRect(to - unit * 0.5, -unit * 0.43, unit * 0.5, unit * 0.82);
}

function drawHandle(
    context: CanvasRenderingContext2D,
    from: number,
    width: number,
    unit: number,
) {
    const start = from + unit * 0.3;
    const half = unit * 0.46;

    context.save();
    context.beginPath();
    context.rect(start, -half, width, half * 2);
    context.clip();
    context.fillStyle = '#efe6d2';
    context.fillRect(start, -half, width, half * 2);
    context.strokeStyle = '#1b2036';
    context.lineWidth = unit * 0.34;

    // Crossing cords leave diamonds of the pale skin below.
    for (let x = start - unit; x < width; x += unit * 0.98) {
        context.beginPath();
        context.moveTo(x, -half);
        context.lineTo(x + unit * 0.98, half);
        context.moveTo(x, half);
        context.lineTo(x + unit * 0.98, -half);
        context.stroke();
    }

    const round = context.createLinearGradient(0, -half, 0, half);

    round.addColorStop(0, 'rgb(0 0 0 / 0.45)');
    round.addColorStop(0.3, 'rgb(255 255 255 / 0.12)');
    round.addColorStop(1, 'rgb(0 0 0 / 0.55)');
    context.fillStyle = round;
    context.fillRect(start, -half, width, half * 2);
    context.restore();

    context.fillStyle = '#d9a441';
    context.fillRect(start - unit * 0.02, -half * 1.05, unit * 0.2, half * 2.1);

    const guard = context.createLinearGradient(0, -unit, 0, unit);

    guard.addColorStop(0, '#6a6f7c');
    guard.addColorStop(0.25, '#2b2e38');
    guard.addColorStop(1, '#101218');
    context.fillStyle = guard;
    context.beginPath();
    context.roundRect(from, -unit * 0.95, unit * 0.3, unit * 1.9, unit * 0.13);
    context.fill();
}

function drawSheath(
    context: CanvasRenderingContext2D,
    mouth: number,
    width: number,
    unit: number,
) {
    const half = unit * 0.56;
    const lacquer = context.createLinearGradient(0, -half, 0, half);

    lacquer.addColorStop(0, '#1b1c24');
    lacquer.addColorStop(0.2, '#7d8296');
    lacquer.addColorStop(0.3, '#22232d');
    lacquer.addColorStop(1, '#07070b');
    context.fillStyle = lacquer;
    context.fillRect(-width, -half, mouth + width, half * 2);

    const gold = context.createLinearGradient(0, -half, 0, half);

    gold.addColorStop(0, '#8a5f1c');
    gold.addColorStop(0.25, '#ffe6a0');
    gold.addColorStop(1, '#7a5216');
    context.fillStyle = gold;
    context.fillRect(
        mouth - unit * 0.42,
        -half * 1.08,
        unit * 0.42,
        half * 2.16,
    );
    context.fillRect(mouth - unit * 1.9, -half * 1.05, unit * 0.16, half * 2.1);
}

function drawGlint(
    context: CanvasRenderingContext2D,
    { x, y }: Point,
    size: number,
    strength: number,
) {
    const reach = size * (0.4 + 0.6 * strength);

    context.save();
    context.translate(x, y);
    context.globalAlpha = strength;
    context.fillStyle = '#fff';
    context.beginPath();

    for (let ray = 0; ray < 8; ray++) {
        const angle = (ray * Math.PI) / 4;
        const length = ray % 2 === 0 ? reach : reach * 0.06;

        context.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
    }

    context.fill();
    context.restore();
}

/** Cherry petals in the wind, always in the same places for a given moment. */
export function drawPetals(
    context: CanvasRenderingContext2D,
    { width, height }: Scene,
    time: number,
    strength: number,
) {
    const size = Math.min(width, height) * 0.017 + 3;

    for (let index = 0; index < 30; index++) {
        const part = (step: number) => (index * step + step * 0.7) % 1;
        const speed = 0.05 + part(0.37) * 0.07;
        const x = ((part(0.618) + time * speed) % 1.1) - 0.05;
        const y =
            ((part(0.283) + time * speed * 0.62) % 1.1) -
            0.05 +
            Math.sin(time * 1.4 + index) * 0.015;
        // They dissolve before the edges of the stage.
        const edge = clamp((1 - Math.hypot(x * 2 - 1, y * 2 - 1)) * 3.2);

        context.save();
        context.globalAlpha = strength * edge * (0.55 + part(0.53) * 0.45);
        context.translate(x * width, y * height);
        context.rotate(time * (0.6 + part(0.71)) + index);
        context.scale(
            size,
            size * (0.35 + 0.65 * Math.abs(Math.sin(time * 1.7 + index))),
        );
        context.fillStyle = index % 3 === 0 ? '#ffd9e4' : '#f7a8c0';
        context.beginPath();
        context.moveTo(0, 1);
        context.bezierCurveTo(-0.9, 0.4, -0.7, -0.8, -0.14, -0.95);
        context.lineTo(0, -0.7);
        context.lineTo(0.14, -0.95);
        context.bezierCurveTo(0.7, -0.8, 0.9, 0.4, 0, 1);
        context.fill();
        context.restore();
    }
}
