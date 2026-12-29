import type { Point } from '../glass/shatter';

/** All lengths are fractions of the cat's height. */
export type CatPose = {
    /** Where the pupils and the face point, from -1 to 1. */
    look: Point;
    /** 0 for wide open eyes, 1 for closed. */
    lids: number;
    /** How far the head leans to the side, in radians. */
    tilt: number;
    /** The right paw, or null when it stands on the shelf. */
    reach: Point | null;
    /** How much the cat licks its left paw, from 0 to 1. */
    lick: number;
    /** How much of the tail hangs over the shelf, from 0 to 1. */
    tail: number;
    clock: number;
};

const fur = '#747d91';
const furLight = '#8d96a9';
const furDark = '#4a5164';
const white = '#f4f1ea';
const pink = '#e8919a';
const dark = '#23262f';

/** Sits on `base`; ears included it is `height` tall. */
export function drawCat(
    context: CanvasRenderingContext2D,
    base: Point,
    height: number,
    pose: CatPose,
) {
    context.save();
    context.translate(base.x, base.y);
    context.scale(height, height);
    context.lineCap = 'round';
    context.lineJoin = 'round';

    context.save();
    context.translate(-0.18, -0.05);
    context.scale(pose.tail, pose.tail);
    context.translate(0.18, 0.05);
    drawTail(context, pose.clock);
    context.restore();
    drawBody(context, pose);

    const lean = pose.reach ? pose.reach.x * 0.09 : 0;

    context.save();
    context.translate(lean, -0.5 + pose.lick * 0.02);
    context.rotate(pose.tilt);
    context.translate(0, 0.5);
    drawHead(context, pose);
    context.restore();

    if (pose.lick > 0) {
        const bob = Math.sin(pose.clock * 9) * 0.018 * pose.lick;

        drawArm(context, { x: -0.13, y: -0.36 }, -1, {
            x: -0.085 + 0.045 * pose.lick,
            y: -0.02 - 0.53 * pose.lick + bob,
        });
    }

    if (pose.reach) {
        drawArm(context, { x: 0.13 + lean * 0.7, y: -0.37 }, 1, pose.reach);
    }

    context.restore();
}

/** The upper half of a face behind an edge, with both paws over it. */
export function drawPeekingCat(
    context: CanvasRenderingContext2D,
    edge: Point,
    height: number,
    grip: number,
    shown: number,
    pose: CatPose,
) {
    context.save();
    context.translate(edge.x, edge.y);
    context.scale(height, height);
    context.lineCap = 'round';
    context.lineJoin = 'round';

    context.save();
    context.beginPath();
    context.rect(-1, -2, 2, 2);
    context.clip();
    context.translate(0, 0.56 + (1 - shown) * 0.5);
    drawHead(context, pose);
    context.restore();

    const held = Math.min(shown * 2, 1);

    if (held > 0) {
        for (const side of [-1, 1]) {
            context.save();
            context.beginPath();
            context.rect(-1, -2, 2, 2 + held * 0.12);
            context.clip();
            drawPaw(
                context,
                { x: side * grip, y: 0.03 - (1 - held) * 0.1 },
                Math.PI / 2,
            );
            context.restore();
        }
    }

    context.restore();
}

function drawTail(context: CanvasRenderingContext2D, clock: number) {
    const swing = Math.sin(clock * 2.1);
    const curl = Math.sin(clock * 2.1 - 1.1);
    const end = { x: -0.44 + curl * 0.07, y: 0.3 - Math.abs(curl) * 0.05 };
    const trace = () => {
        context.beginPath();
        context.moveTo(-0.18, -0.05);
        context.bezierCurveTo(
            -0.42,
            -0.02,
            -0.4 + swing * 0.04,
            0.1,
            -0.36 + swing * 0.06,
            0.17,
        );
        context.quadraticCurveTo(-0.34 + swing * 0.07, 0.27, end.x, end.y);
    };

    context.strokeStyle = furDark;
    context.lineWidth = 0.088;
    trace();
    context.stroke();

    // The rings are dashes of the lighter fur over the dark tail.
    context.save();
    context.strokeStyle = fur;
    context.lineCap = 'butt';
    context.setLineDash([0.075, 0.035]);
    trace();
    context.stroke();
    context.restore();

    context.fillStyle = furDark;
    context.beginPath();
    context.arc(end.x, end.y, 0.044, 0, 7);
    context.fill();
}

function drawBody(
    context: CanvasRenderingContext2D,
    { reach, lick, clock }: CatPose,
) {
    const breath = Math.sin(clock * 2.6) * 0.004;
    const shoulder = 0.155 + breath;
    const lean = reach ? reach.x * 0.07 : 0;
    const shade = context.createLinearGradient(-0.3, 0, 0.3, 0);

    shade.addColorStop(0, furDark);
    shade.addColorStop(0.3, fur);
    shade.addColorStop(0.65, furLight);
    shade.addColorStop(1, fur);

    const trace = () => {
        context.beginPath();
        context.moveTo(-shoulder + lean, -0.58);
        context.bezierCurveTo(-0.22 + lean, -0.4, -0.33, -0.24, -0.3, -0.07);
        context.quadraticCurveTo(-0.29, 0, -0.2, 0);
        context.lineTo(0.2, 0);
        context.quadraticCurveTo(0.29, 0, 0.3, -0.07);
        context.bezierCurveTo(
            0.33,
            -0.24,
            0.22 + lean,
            -0.4,
            shoulder + lean,
            -0.58,
        );
        context.closePath();
    };

    context.fillStyle = shade;
    trace();
    context.fill();

    context.save();
    trace();
    context.clip();
    context.strokeStyle = furDark;
    context.lineWidth = 0.028;

    for (const side of [-1, 1]) {
        for (const [index, y] of [-0.38, -0.3, -0.22].entries()) {
            context.beginPath();
            context.moveTo(side * 0.34, y - 0.03);
            context.quadraticCurveTo(
                side * 0.24,
                y - 0.02,
                side * (0.17 + index * 0.012),
                y + 0.03,
            );
            context.stroke();
        }
    }

    context.restore();

    // The chest, a little ragged at the bottom.
    context.fillStyle = white;
    context.beginPath();
    context.moveTo(-0.11 + lean, -0.56);
    context.bezierCurveTo(-0.15 + lean, -0.44, -0.12, -0.34, -0.06, -0.27);
    context.lineTo(-0.045, -0.295);
    context.lineTo(0, -0.23);
    context.lineTo(0.045, -0.295);
    context.lineTo(0.06, -0.27);
    context.bezierCurveTo(0.12, -0.34, 0.15 + lean, -0.44, 0.11 + lean, -0.56);
    context.fill();

    for (const side of [-1, 1]) {
        context.fillStyle = side < 0 ? fur : furLight;
        context.beginPath();
        context.ellipse(side * 0.215, -0.09, 0.1, 0.1, 0, 0, 7);
        context.fill();
        context.strokeStyle = 'rgb(35 38 47 / 0.35)';
        context.lineWidth = 0.01;
        context.beginPath();
        context.arc(
            side * 0.215,
            -0.09,
            0.1,
            side < 0 ? -1.3 : Math.PI + 1.3,
            side < 0 ? 0.6 : Math.PI - 0.6,
            side > 0,
        );
        context.stroke();
        context.fillStyle = white;
        context.beginPath();
        context.ellipse(side * 0.22, -0.026, 0.075, 0.03, 0, 0, 7);
        context.fill();
    }

    if (lick === 0) {
        drawArm(context, { x: -0.085, y: -0.3 }, -1, { x: -0.075, y: -0.045 });
    }

    if (!reach) {
        drawArm(context, { x: 0.085, y: -0.3 }, 1, { x: 0.075, y: -0.045 });
    }
}

/** From the shoulder to the paw; the elbow bends outwards when they are close. */
function drawArm(
    context: CanvasRenderingContext2D,
    shoulder: Point,
    side: number,
    paw: Point,
) {
    const across = paw.x - shoulder.x;
    const down = paw.y - shoulder.y;
    const length = Math.hypot(across, down);
    const slack = Math.sqrt(Math.max(0.25 ** 2 - length ** 2, 0)) * 0.7;
    // A stretched arm still sags a little.
    const sag = slack * 0.6 + Math.abs(across) * 0.09;
    const elbow = {
        x: (shoulder.x + paw.x) / 2 + side * slack,
        y: (shoulder.y + paw.y) / 2 + sag,
    };
    // The outline fades out at the shoulder, where the arm grows out of the body.
    const outline = context.createRadialGradient(
        shoulder.x,
        shoulder.y,
        0.06,
        shoulder.x,
        shoulder.y,
        0.17,
    );

    outline.addColorStop(0, 'rgb(35 38 47 / 0)');
    outline.addColorStop(1, 'rgb(35 38 47 / 0.3)');

    for (const [color, border] of [
        [outline, 0.007],
        [furLight, 0],
    ] as const) {
        context.fillStyle = color;
        context.beginPath();

        // Circles along the way, because the arm gets thinner towards the paw.
        for (let step = 0; step <= 24; step++) {
            const t = step / 24;
            const x =
                (1 - t) ** 2 * shoulder.x +
                2 * t * (1 - t) * elbow.x +
                t ** 2 * paw.x;
            const y =
                (1 - t) ** 2 * shoulder.y +
                2 * t * (1 - t) * elbow.y +
                t ** 2 * paw.y;
            const radius = 0.062 - t * 0.016 + border;

            context.moveTo(x + radius, y);
            context.arc(x, y, radius, 0, 7);
        }

        context.fill();
    }

    drawPaw(context, paw, Math.atan2(paw.y - elbow.y, paw.x - elbow.x));
}

/** The toes point along the angle. */
function drawPaw(
    context: CanvasRenderingContext2D,
    { x, y }: Point,
    angle: number,
) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = white;
    context.strokeStyle = 'rgb(35 38 47 / 0.3)';
    context.lineWidth = 0.009;
    context.beginPath();
    context.ellipse(0.01, 0, 0.058, 0.062, 0, 0, 7);
    context.fill();
    context.stroke();
    context.strokeStyle = 'rgb(35 38 47 / 0.55)';
    context.beginPath();

    for (const toe of [-0.022, 0.022]) {
        context.moveTo(0.035, toe);
        context.lineTo(0.062, toe * 1.1);
    }

    context.stroke();
    context.restore();
}

function drawHead(
    context: CanvasRenderingContext2D,
    { look, lids, lick, clock }: CatPose,
) {
    // A twitch of one ear every few seconds.
    const twitch = Math.max(Math.sin(clock * 1.3) - 0.96, 0) * 25;
    const flick = Math.sin(clock * 40) * twitch * 0.12;

    context.save();
    context.translate(0, -0.7);

    for (const side of [-1, 1]) {
        context.save();
        context.scale(side, 1);
        context.translate(0.15 - look.x * side * 0.012, -0.12);
        context.rotate(side > 0 ? flick : 0);
        context.fillStyle = side < 0 ? fur : furLight;
        context.beginPath();
        context.moveTo(-0.095, -0.02);
        context.quadraticCurveTo(-0.03, -0.13, 0.055, -0.18);
        context.quadraticCurveTo(0.085, -0.19, 0.088, -0.155);
        context.quadraticCurveTo(0.1, -0.04, 0.075, 0.06);
        context.fill();
        context.fillStyle = pink;
        context.beginPath();
        context.moveTo(-0.045, -0.02);
        context.quadraticCurveTo(0, -0.1, 0.055, -0.14);
        context.quadraticCurveTo(0.07, -0.05, 0.05, 0.03);
        context.fill();
        context.restore();
    }

    const shade = context.createRadialGradient(0.07, -0.1, 0.03, 0, 0, 0.3);

    shade.addColorStop(0, furLight);
    shade.addColorStop(0.7, fur);
    shade.addColorStop(1, furDark);

    const trace = () => {
        context.beginPath();
        context.moveTo(0, -0.185);
        context.bezierCurveTo(0.16, -0.19, 0.255, -0.09, 0.26, 0.03);
        context.bezierCurveTo(0.262, 0.14, 0.13, 0.195, 0, 0.195);
        context.bezierCurveTo(-0.13, 0.195, -0.262, 0.14, -0.26, 0.03);
        context.bezierCurveTo(-0.255, -0.09, -0.16, -0.19, 0, -0.185);
    };

    context.fillStyle = shade;
    trace();
    context.fill();

    context.save();
    trace();
    context.clip();
    context.strokeStyle = furDark;
    context.lineWidth = 0.026;
    context.beginPath();

    for (const stripe of [-0.055, 0, 0.055]) {
        context.moveTo(stripe * 1.2 + look.x * 0.02, -0.2);
        context.lineTo(stripe + look.x * 0.035, stripe === 0 ? -0.085 : -0.11);
    }

    for (const side of [-1, 1]) {
        for (const y of [0.025, 0.08]) {
            context.moveTo(side * 0.28, y - 0.01);
            context.lineTo(side * 0.215 + look.x * 0.01, y);
        }
    }

    context.stroke();

    // The face slides over the head, which makes it look around.
    context.translate(look.x * 0.045, look.y * 0.03);
    context.fillStyle = white;
    context.beginPath();
    context.ellipse(-0.05, 0.1, 0.075, 0.06, 0.15, 0, 7);
    context.ellipse(0.05, 0.1, 0.075, 0.06, -0.15, 0, 7);
    context.ellipse(0, 0.15, 0.06, 0.045, 0, 0, 7);
    context.fill();
    context.beginPath();
    context.moveTo(-0.03, 0.09);
    context.quadraticCurveTo(-0.012, 0, 0, -0.05);
    context.quadraticCurveTo(0.012, 0, 0.03, 0.09);
    context.fill();

    for (const side of [-1, 1]) {
        drawEye(context, side, look, lids);
    }

    context.fillStyle = pink;
    context.beginPath();
    context.moveTo(-0.028, 0.055);
    context.quadraticCurveTo(0, 0.045, 0.028, 0.055);
    context.quadraticCurveTo(0.018, 0.08, 0, 0.086);
    context.quadraticCurveTo(-0.018, 0.08, -0.028, 0.055);
    context.fill();

    if (lick > 0) {
        const out = lick * (0.6 + 0.4 * Math.sin(clock * 9));

        context.beginPath();
        context.ellipse(0, 0.12 + out * 0.022, 0.022, 0.03, 0, 0, 7);
        context.fill();
    }

    context.strokeStyle = dark;
    context.lineWidth = 0.009;
    context.beginPath();
    context.moveTo(-0.045, 0.112);
    context.quadraticCurveTo(-0.02, 0.13, 0, 0.108);
    context.quadraticCurveTo(0.02, 0.13, 0.045, 0.112);
    context.moveTo(0, 0.086);
    context.lineTo(0, 0.108);
    context.stroke();
    context.restore();

    context.strokeStyle = 'rgb(255 255 255 / 0.85)';
    context.lineWidth = 0.006;
    context.beginPath();

    for (const side of [-1, 1]) {
        for (const angle of [-0.02, 0.025, 0.07]) {
            context.moveTo(side * 0.11 + look.x * 0.045, 0.09 + angle * 0.4);
            context.quadraticCurveTo(
                side * 0.24,
                0.07 + angle,
                side * 0.36,
                0.09 + angle * 2.2,
            );
        }
    }

    context.stroke();
    context.restore();
}

function drawEye(
    context: CanvasRenderingContext2D,
    side: number,
    look: Point,
    lids: number,
) {
    context.save();
    context.translate(side * 0.108, -0.012);

    if (lids > 0.93) {
        context.strokeStyle = dark;
        context.lineWidth = 0.012;
        context.beginPath();
        context.arc(0, -0.03, 0.055, 0.5, Math.PI - 0.5);
        context.stroke();
        context.restore();

        return;
    }

    context.beginPath();
    context.ellipse(0, 0, 0.062, 0.06, 0, 0, 7);
    context.fillStyle = '#d8e36a';
    context.fill();
    context.save();
    context.clip();

    const iris = context.createRadialGradient(0, 0.02, 0.01, 0, 0, 0.065);

    iris.addColorStop(0, '#eef08a');
    iris.addColorStop(1, '#9dbb3c');
    context.fillStyle = iris;
    context.fillRect(-0.1, -0.1, 0.2, 0.2);
    context.fillStyle = dark;
    context.beginPath();
    context.ellipse(look.x * 0.026, look.y * 0.02, 0.026, 0.044, 0, 0, 7);
    context.fill();
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(look.x * 0.026 + 0.012, look.y * 0.02 - 0.02, 0.01, 0, 7);
    context.fill();

    // The lid comes down flat, which gives the unimpressed stare.
    context.fillStyle = fur;
    context.fillRect(-0.1, -0.1, 0.2, 0.04 + lids * 0.12);
    context.fillStyle = dark;
    context.fillRect(-0.1, -0.064 + lids * 0.12, 0.2, 0.009);
    context.restore();
    context.strokeStyle = dark;
    context.lineWidth = 0.009;
    context.beginPath();
    context.ellipse(0, 0, 0.062, 0.06, 0, 0, 7);
    context.stroke();
    context.restore();
}
