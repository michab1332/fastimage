import { barHeight, drawBar } from '../bar';
import { between, ease, easeOut, easeOutBack, random } from '../easing';
import { addPaper } from '../figure/addPaper';
import { drawShadow } from '../figure/drawShadow';
import { FigurePainter } from '../figure/FigurePainter';
import fragment from '../figure/paper.frag.glsl?raw';
import { aimCamera, createMeshProgram } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { planBites } from './bites';
import type { Bite } from './bites';
import creature from './creature.glsl?raw';
import { mirrored, mouthHeight, setCreature, standing } from './setCreature';
import type { Pose } from './setCreature';

/** Drawings of the creature per second. */
const rate = 12;

/** Moments of the first phase, in seconds. */
const peeksAt = 0.25;
const looksAt = 1.05;
const jumpsAt = 1.6;
const standsAt = 1.95;
const grabsAt = 2.05;
const holdsAt = 2.55;
const eatsAt = 2.7;
const biteLasts = 0.46;
/** The part of a bite when the teeth meet. */
const chompsAt = 0.32;

/** Moments of the last phase, in seconds. */
const gulpsAt = 0.85;
const swallowedAt = 1.2;
const runsAt = 1.7;
const goneAt = 2.4;
const landsAt = 3.05;

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** Sizes of the scene in CSS pixels. */
type Layout = {
    x: number;
    ground: number;
    /** Height of the creature. */
    size: number;
    /** The photo in its hands. */
    sheet: { width: number; height: number };
    bites: Bite[];
};

type Point = { x: number; y: number };

/** The photo in the hands, and how much of it is gone. */
type Meal = { corner: Point; eaten: number; part: number };

/**
 * A strange creature creeps out from behind the bar and munches the photo. Once
 * it notices the viewer, it stuffs the rest into its mouth and runs away, but
 * the new photo gets spat out.
 */
export class SnackEffect implements ConversionEffect {
    readonly durations = { destroy: 4.5, hold: 1, rebuild: 3.6 };

    private readonly program = createMeshProgram(fragment);
    private readonly painter = new FigurePainter(creature, setCreature);
    private clock = 0;
    private noticedAt = Infinity;
    private pose = standing;
    private poseKey = '';
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect, phase }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase === 'rebuild') {
            this.noticedAt = Math.min(this.noticedAt, this.clock);
        }

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, rect, width, phase, elapsed } = scene;
        const layout = layOut(scene);
        const { ground, size } = layout;
        const isCaught = phase === 'rebuild';
        const step = (time: number) => Math.floor(time * rate + 0.001) / rate;
        const eating = step(Math.min(this.clock, this.noticedAt));
        const time = isCaught ? step(elapsed) : eating;
        const meal = mealAt(eating, layout, isCaught ? time : 0);
        const key = [isCaught, time, width].join();

        if (key !== this.poseKey) {
            this.poseKey = key;
            this.pose = isCaught
                ? caughtPose(time, meal, layout)
                : eatingPose(time, meal, layout);
        }

        const isBehindBar = !isCaught && this.clock < jumpsAt + 0.12;
        const lift = isCaught ? hopAt(elapsed) : emergedAt(this.clock);
        const x = isCaught
            ? layout.x +
              between(elapsed, runsAt, goneAt) ** 1.5 *
                  (width - layout.x + size * 0.8)
            : layout.x;
        // The photo turns edge-on when it goes from the back to the front.
        const isInFront = isCaught
            ? elapsed < goneAt
            : between(this.clock, grabsAt, holdsAt) > 0.36;

        if (!isInFront) {
            this.drawPhoto(scene, layout, meal);
        }

        drawBar(context, rect);

        if (!isBehindBar && x < width + size) {
            drawShadow(context, {
                x,
                y: ground,
                size: size * 0.9,
                lift: Math.max(lift, 0) * size,
            });
        }

        context.save();

        if (isBehindBar) {
            context.beginPath();
            context.rect(0, 0, width, ground);
            context.clip();
        }

        if (this.clock > peeksAt && x < width + size) {
            this.painter.draw(context, this.pose, {
                x,
                y: ground - lift * size,
                size,
            });
        }

        context.restore();

        if (isBehindBar) {
            const reach = ease(between(this.clock, 0, peeksAt + 0.1));

            for (const side of [-1, 1]) {
                drawFingers(context, {
                    x: layout.x + side * Math.min(size * 0.34, rect.width / 2),
                    y: ground + barHeight * 0.4,
                    size: size * reach,
                    angle: 0,
                });
            }
        }

        if (!isInFront) {
            return;
        }

        this.drawPhoto(scene, layout, meal);

        const isHolding = isCaught ? elapsed < gulpsAt : this.clock >= holdsAt;

        if (isHolding) {
            this.drawGrip(context, layout, meal);
        }

        this.drawCrumbs(scene, layout);
    }

    dispose() {
        this.program.dispose();
        this.painter.dispose();
    }

    private drawPhoto(scene: Scene, layout: Layout, meal: Meal) {
        const { context, width, height, rect, phase, elapsed } = scene;
        const { program } = this;
        const { sheet, bites, size } = layout;
        const isCaught = phase === 'rebuild';
        const isBack = isCaught && elapsed >= goneAt;
        const grabbed = isCaught ? 1 : between(this.clock, grabsAt, holdsAt);
        const gulp = isCaught
            ? between(elapsed, gulpsAt, swallowedAt - 0.06)
            : 0;

        if (isCaught && !isBack && gulp === 1) {
            return;
        }

        const place = isBack
            ? spatOut(scene, elapsed)
            : grabbed < 1
              ? grabbedPhoto(scene, layout, meal, grabbed)
              : gulpedPhoto(layout, meal, ease(gulp));
        const middle = {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
        };
        const eaten = isBack ? [] : bites.slice(0, meal.eaten);
        const vertices: number[] = [];

        aimCamera(
            program,
            scene,
            Math.max(rect.width, rect.height, size) * 2.4,
        );
        program.setUniform('uConverted', isBack ? 1 : 0);
        program.setUniform(
            'uLoose',
            isBack ? 1 - between(elapsed, landsAt, landsAt + 0.3) : grabbed,
        );
        program.setUniform('uSheet', sheet.width, sheet.height);
        program.setUniform('uBiteCount', eaten.length);

        for (const [index, { x, y, radius }] of eaten.entries()) {
            program.setUniform(`uBites[${index}]`, x, y, radius);
        }

        addPaper(vertices, (u, v) => {
            const { x, y, z } = place(u, v);

            return { x: x - middle.x, y: y - middle.y, z };
        });
        program.drawTriangles(vertices);
        context.drawImage(program.canvas, 0, 0, width, height);
    }

    /** Fingers over the edges of the photo; the palms are behind it. */
    private drawGrip(
        context: CanvasRenderingContext2D,
        { sheet, size }: Layout,
        { corner }: Meal,
    ) {
        for (const side of [0, 1]) {
            drawFingers(context, {
                x: corner.x + side * sheet.width + (side - 0.5) * size * 0.07,
                y: corner.y + sheet.height * gripHeight,
                size,
                angle: side === 0 ? -Math.PI / 2 : Math.PI / 2,
            });
        }
    }

    private drawCrumbs({ context, photo }: Scene, layout: Layout) {
        const { x, ground, size, sheet, bites } = layout;
        const newest = Math.floor((this.clock - eatsAt) / biteLasts);
        const scale = photo.width / sheet.width;

        for (let index = Math.max(newest - 1, 0); index <= newest; index++) {
            const since = this.clock - eatsAt - (index + chompsAt) * biteLasts;

            if (since < 0 || eatsAt + index * biteLasts > this.noticedAt) {
                continue;
            }

            const bite = bites[index % bites.length]!;

            for (let crumb = 0; crumb < 9; crumb++) {
                const seed = index * 17 + crumb;
                const side = size * (0.014 + random(seed) * 0.022);
                const y =
                    ground -
                    size * 0.56 +
                    since * size * (random(seed + 0.2) - 0.75) * 0.9 +
                    since ** 2 * size * 2.6;

                if (y > ground - side / 2) {
                    continue;
                }

                context.save();
                context.translate(
                    x +
                        (random(seed + 0.4) - 0.5) * size * 0.2 +
                        since * (random(seed + 0.6) - 0.5) * size * 1.1,
                    y,
                );
                context.rotate(since * (random(seed + 0.8) - 0.5) * 24);
                context.drawImage(
                    photo,
                    bite.x * scale,
                    bite.y * scale,
                    side * scale,
                    side * scale,
                    -side / 2,
                    -side / 2,
                    side,
                    side,
                );
                context.restore();
            }
        }
    }
}

/** Where the hands hold the photo, from its top to its bottom. */
const gripHeight = 0.8;

function layOut({ width, height, rect }: Scene): Layout {
    const ground = rect.y + rect.height + 1;
    // A panorama stands in the middle of the stage, with less room above it.
    const size = Math.min(height * 0.68, width * 0.62, ground * 0.8);
    const scale = Math.min(
        (size * 0.95) / rect.width,
        (size * 0.5) / rect.height,
    );
    const sheet = {
        // A narrow strip gets wider, or the hands would cover all of it.
        width: Math.max(rect.width * scale, size * 0.24),
        height: rect.height * scale,
    };

    return {
        x: width / 2,
        ground,
        size,
        sheet,
        bites: planBites(sheet, size * 0.115),
    };
}

/** How high the creature stands; below 0 it is still behind the bar. */
function emergedAt(time: number): number {
    if (time < jumpsAt) {
        const peek = ease(between(time, peeksAt, looksAt));
        const duck = ease(between(time, jumpsAt - 0.16, jumpsAt));

        return mix(-1.2, -0.76, peek) - duck * 0.12;
    }

    const jump = between(time, jumpsAt, standsAt);

    return (
        mix(-0.88, 0, easeOut(between(jump, 0, 0.5))) +
        Math.sin(between(jump, 0.2, 1) * Math.PI) * 0.05
    );
}

/** A start of fright, and bounces on the run. */
function hopAt(time: number): number {
    if (time < runsAt) {
        return Math.sin(between(time, 0, 0.2) * Math.PI) * 0.05;
    }

    return Math.abs(Math.sin((time - runsAt) * 17)) * 0.06;
}

/** Follows the bites, so that the mouth always meets the next one. */
function mealAt(time: number, layout: Layout, sinceNoticed: number): Meal {
    const { x, ground, size, bites } = layout;
    const count = Math.max((time - eatsAt) / biteLasts, 0);
    const index = Math.floor(count);
    const part = count - index;
    const isHungry = index < bites.length;
    const last = bites.at(-1)!;
    const target = bites[index] ?? last;
    const before = bites[index - 1] ?? target;
    const travel = ease(between(part, 0, 0.2));
    const raised =
        isHungry && time >= eatsAt
            ? ease(between(part, 0.05, 0.25)) *
              (1 - ease(between(part, chompsAt + 0.08, 0.7)))
            : 0;
    const lowered = 1 - raised * (1 - between(sinceNoticed, 0, 0.2));

    return {
        corner: {
            x: x - mix(before.x, target.x, travel),
            y:
                ground -
                size * mouthHeight(standing) -
                mix(before.y, target.y, travel) +
                lowered * size * 0.13,
        },
        eaten: Math.min(index + (part > chompsAt ? 1 : 0), bites.length),
        part,
    };
}

/** Palms at the edges of the photo, in heights of the creature. */
function holdingHands(
    { corner }: Meal,
    { x, ground, size, sheet }: Layout,
): Pose['hands'] {
    const y = (ground - corner.y - sheet.height * gripHeight) / size - 0.02;

    return [
        { x: (corner.x - x) / size - 0.02, y, z: 0.3 },
        { x: (corner.x + sheet.width - x) / size + 0.02, y, z: 0.3 },
    ];
}

function eatingPose(time: number, meal: Meal, layout: Layout): Pose {
    if (time < jumpsAt) {
        // Only the eyes are out, on the lookout for anybody around.
        const isBlinking = time > 1.32 && time < 1.42;

        return {
            ...standing,
            lookX: time < looksAt - 0.15 ? 0 : time < 1.34 ? -1 : 1,
            lookY: 0.15,
            lid: isBlinking ? 1 : 0.35,
            sway: time < 1.34 ? -0.5 : 0.5,
        };
    }

    if (time < grabsAt) {
        const isLanding = time > standsAt - 0.1;

        return {
            ...standing,
            squash: isLanding ? 0.88 : 1.08,
            lookX: -0.4,
            lookY: 0.9,
            lid: 0,
            open: 0.35,
            hands: mirrored(0.5, isLanding ? 0.4 : 0.75, 0.1),
        };
    }

    if (time < holdsAt) {
        return {
            ...standing,
            squash: 1.05,
            lookY: 0.7,
            lid: 0,
            open: 0.6,
            sway: 0.4,
            hands: mirrored(
                0.46,
                mix(0.95, 0.35, between(time, grabsAt, holdsAt)),
                0.25,
            ),
        };
    }

    const { part } = meal;
    const isBiting = time >= eatsAt && part < chompsAt;
    const chew = Math.sin(part * Math.PI * 6);
    const bite = Math.floor((time - eatsAt) / biteLasts);
    const full = time < eatsAt || isBiting ? 0.08 : 0.42;

    return {
        ...standing,
        squash: isBiting ? 1.06 : 1 - 0.035 * chew,
        lean: isBiting ? 0 : 0.05 * (bite % 2 === 0 ? 1 : -1),
        lookX: isBiting ? 0 : bite % 2 === 0 ? 0.6 : -0.6,
        lookY: isBiting ? -0.9 : 0.35,
        lid: isBiting ? 0.2 : 0.42,
        open: isBiting ? 0.95 * between(part, 0, 0.2) : 0.07 + 0.07 * chew,
        smile: 1.2,
        // It chews on one side at a time.
        cheeks: bite % 2 === 0 ? [full, 0.08] : [0.08, full],
        sway: chew * 0.5,
        hands: holdingHands(meal, layout),
    };
}

function caughtPose(time: number, meal: Meal, layout: Layout): Pose {
    const shocked: Pose = {
        ...standing,
        lid: 0,
        pupil: 0.42,
        smile: -0.6,
        cheeks: [0.4, 0.08],
        hands: holdingHands(meal, layout),
    };

    if (time < gulpsAt) {
        // It freezes, except for one last careful chew.
        const isChewing = time > 0.5 && time < 0.66;

        return {
            ...shocked,
            squash: time < 0.12 ? 1.1 : 1,
            sway:
                time < 0.25 ? (Math.round(time * rate) % 2 === 0 ? 1 : -1) : 0,
            open: isChewing ? 0.14 : 0.03,
            cheeks: isChewing ? [0.1, 0.4] : [0.4, 0.08],
        };
    }

    if (time < swallowedAt) {
        const gulp = between(time, gulpsAt, swallowedAt);

        return {
            ...shocked,
            squash: 1.1,
            open: gulp < 0.7 ? 1.35 : 0.5,
            pupil: 0.6,
            lookY: -0.5,
            cheeks: [gulp * 0.7, gulp * 0.7],
            hands: mirrored(mix(0.34, 0.16, gulp), 0.5, 0.36),
        };
    }

    // The cheeks wobble like balloons full of water.
    const wobble = Math.sin(time * 24) * 0.08;
    const stuffed: Pose = {
        ...shocked,
        squash: 0.95 - wobble * 0.4,
        smile: 0.4,
        cheeks: [1.05 + wobble, 1.05 - wobble],
        hands: mirrored(0.13, 0.42, 0.42),
    };

    if (time < runsAt) {
        return {
            ...stuffed,
            lookX: time < 1.45 ? -0.9 : 0.9,
            sway: time < 1.45 ? -0.6 : 0.6,
        };
    }

    const stride = (time - runsAt) * 17;
    const foot = (phase: number) => ({
        y: Math.max(Math.sin(stride + phase), 0) * 0.14,
        z: Math.cos(stride + phase) * 0.2,
    });

    return {
        ...stuffed,
        rise: 0.12,
        yaw: 0.95,
        lookX: -0.7,
        sway: Math.sin(stride) * 0.9,
        hands: [
            { x: -0.42, y: 0.5 + Math.sin(stride) * 0.12, z: 0.2 },
            { x: 0.42, y: 0.5 - Math.sin(stride) * 0.12, z: 0.2 },
        ],
        feet: [
            { x: -0.13, ...foot(0) },
            { x: 0.13, ...foot(Math.PI) },
        ],
    };
}

type Place = (u: number, v: number) => Vector;

/** Snatched from the bar: it turns around once on the way to the hands. */
function grabbedPhoto(
    { rect }: Scene,
    { sheet }: Layout,
    { corner }: Meal,
    grabbed: number,
): Place {
    const t = ease(grabbed);
    const center = {
        x: mix(rect.x + rect.width / 2, corner.x + sheet.width / 2, t),
        y: mix(rect.y + rect.height / 2, corner.y + sheet.height / 2, t),
    };
    const width = mix(rect.width, sheet.width, t);
    const height = mix(rect.height, sheet.height, t);

    return (u, v) => {
        const point = { x: (u - 0.5) * width, y: (v - 0.5) * height, z: 0 };
        const turned = rotate(point, yAxis, t * Math.PI * 2);

        return {
            x: center.x + turned.x,
            y: center.y + turned.y,
            z: turned.z * 0.5,
        };
    };
}

/** What is left gets crumpled into the mouth. */
function gulpedPhoto(
    { x, ground, size, sheet }: Layout,
    { corner }: Meal,
    gulp: number,
): Place {
    const mouth = { x, y: ground - size * mouthHeight(standing) };

    return (u, v) => {
        const point = {
            x: corner.x + u * sheet.width,
            y: corner.y + v * sheet.height,
        };
        // The middle goes in first and pulls the edges behind it.
        const late = Math.abs(u - 0.5) + v * 0.4;
        const t = ease(between(gulp, late * 0.35, 0.65 + late * 0.35));
        const fold = Math.sin(u * 13 + v * 6) * Math.sin(t * Math.PI);

        return {
            x: mix(point.x, mouth.x, t),
            y: mix(point.y, mouth.y, t) + fold * size * 0.02,
            z: fold * size * 0.07,
        };
    };
}

/** A crumpled ball flies in, spreads out in the air and lands on the bar. */
function spatOut({ rect, width, height }: Scene, time: number): Place {
    const flight = between(time, goneAt + 0.05, landsAt);
    const open = easeOutBack(between(flight, 0.4, 1));
    const crumple = 1 - between(flight, 0.4, 0.95);
    const arc = Math.sin(flight * Math.PI);
    const since = time - landsAt;
    const squash =
        since > 0 ? Math.exp(-since * 9) * Math.sin(since * 26) * 0.08 : 0;
    const scale = mix(0.16, 1, open);
    const small = Math.min(rect.width, rect.height, height * 0.5);
    const center = {
        x: mix(width + small * 0.3, rect.x + rect.width / 2, easeOut(flight)),
        y: rect.y + rect.height / 2 - arc * height * 0.06,
    };
    const floor = rect.y + rect.height;

    return (u, v) => {
        const point = {
            x: (u - 0.5) * mix(rect.width, small, crumple) * scale,
            y: (v - 0.5) * mix(rect.height, small, crumple) * scale,
            z: 0,
        };
        const dent = small * scale * 0.3 * crumple;
        const crumpled = {
            x: point.x + Math.sin(v * 17 + u * 5) * dent * 0.5,
            y: point.y + Math.sin(u * 19 - v * 4) * dent * 0.5,
            z: Math.sin(u * 15 + 1) * Math.sin(v * 14) * dent,
        };
        const turned = rotate(
            rotate(crumpled, zAxis, (1 - easeOut(flight)) * 9),
            xAxis,
            arc * 0.4,
        );

        return {
            x: center.x + turned.x * (1 + squash * 0.4),
            y: floor - (floor - center.y - turned.y) * (1 - squash),
            z: turned.z,
        };
    };
}

/** Three fingers that reach over an edge; they point down at an angle of 0. */
function drawFingers(
    context: CanvasRenderingContext2D,
    {
        x,
        y,
        size,
        angle,
    }: { x: number; y: number; size: number; angle: number },
) {
    const thickness = size * 0.052;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.lineCap = 'round';

    for (const [color, width] of [
        ['rgb(33 15 51)', thickness + size * 0.015],
        ['rgb(129 82 220)', thickness],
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
