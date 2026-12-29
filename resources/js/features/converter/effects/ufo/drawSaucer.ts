const lightColors = ['#ff5a4f', '#ffd23f', '#5be37d', '#58c7ff'];
const lightCount = 9;

/** A flying saucer 1 wide, with its middle at zero. `glow` lights the hatch. */
export function drawSaucer(
    context: CanvasRenderingContext2D,
    clock: number,
    glow: number,
) {
    drawDome(context, clock);

    // The underside with a hatch for the beam.
    context.fillStyle = '#2b3040';
    context.beginPath();
    context.ellipse(0, 0.055, 0.33, 0.085, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = `rgb(190 255 200 / ${0.25 + glow * 0.75})`;
    context.beginPath();
    context.ellipse(0, 0.1, 0.15, 0.032, 0, 0, Math.PI * 2);
    context.fill();

    const metal = context.createLinearGradient(0, -0.1, 0, 0.1);

    metal.addColorStop(0, '#eef2f7');
    metal.addColorStop(0.45, '#a9b3c2');
    metal.addColorStop(0.55, '#6d7789');
    metal.addColorStop(1, '#3d4456');
    context.fillStyle = metal;
    context.beginPath();
    context.ellipse(0, 0, 0.5, 0.095, 0, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = '#d5dce6';
    context.beginPath();
    context.ellipse(0, -0.045, 0.27, 0.04, 0, 0, Math.PI * 2);
    context.fill();

    for (let index = 0; index < lightCount; index++) {
        const angle = ((index + 0.5) / lightCount) * Math.PI;
        const x = Math.cos(angle) * 0.44;
        const y = Math.sin(angle) * 0.055 + 0.004;
        const isLit = (index + Math.floor(clock * 6)) % 3 === 0;

        context.fillStyle = lightColors[index % lightColors.length] ?? '#fff';
        context.globalAlpha *= isLit ? 0.35 : 0;
        context.beginPath();
        context.arc(x, y, 0.036, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
        context.fillStyle = isLit
            ? (lightColors[index % lightColors.length] ?? '#fff')
            : '#454d60';
        context.beginPath();
        context.arc(x, y, 0.015, 0, Math.PI * 2);
        context.fill();
    }
}

function drawDome(context: CanvasRenderingContext2D, clock: number) {
    context.save();
    context.beginPath();
    context.ellipse(0, -0.05, 0.2, 0.2, 0, Math.PI, 0);
    context.closePath();
    context.fillStyle = '#17324a';
    context.fill();
    context.clip();
    drawAlien(context, clock);
    context.restore();

    context.fillStyle = 'rgb(150 220 255 / 0.28)';
    context.beginPath();
    context.ellipse(0, -0.05, 0.2, 0.2, 0, Math.PI, 0);
    context.fill();
    context.strokeStyle = 'rgb(255 255 255 / 0.75)';
    context.lineWidth = 0.014;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(0, -0.05, 0.165, Math.PI * 1.12, Math.PI * 1.35);
    context.stroke();
}

function drawAlien(context: CanvasRenderingContext2D, clock: number) {
    const isBlinking = clock % 2.4 < 0.12;

    context.save();
    context.translate(Math.sin(clock * 1.7) * 0.03, -0.145);
    context.rotate(Math.sin(clock * 2.3) * 0.12);
    context.fillStyle = '#7ddc5a';
    context.beginPath();
    context.ellipse(0, 0, 0.072, 0.082, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(0, 0.11, 0.06, 0.06, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#10151c';

    for (const side of [-1, 1]) {
        context.beginPath();
        context.ellipse(
            side * 0.031,
            0.012,
            0.02,
            isBlinking ? 0.004 : 0.031,
            side * 0.45,
            0,
            Math.PI * 2,
        );
        context.fill();
    }

    context.restore();
}
