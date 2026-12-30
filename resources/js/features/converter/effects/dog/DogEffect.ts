import { drawBar } from '../bar';
import { between, ease, easeOut, random } from '../easing';
import { aimCamera, createMeshProgram } from '../solids';
import type { ConversionEffect, Rect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { addPaper } from './addPaper';
import { DogPainter } from './drawDog';
import type { Drawing, Eyes } from './drawDog';
import fragment from './paper.frag.glsl?raw';
import { blendPoses, buildSkeleton, gallop, poses } from './poses';
import type { Pose } from './poses';

/** Drawings per second: the dog moves in jumps while the camera stays smooth. */
const calmRate = 12;
const wildRate = 9;

/** Moments of the first phase, in seconds. */
const arrivedAt = 0.6;
const crouchesAt = 1.05;
const leapsAt = 1.3;
const bitesAt = 1.48;
/** One pull with all its weight. */
const pullLasts = 0.66;

/** Moments of the last phase, in seconds. */
const snapsAt = 0.42;
const landsAt = 1.35;
const leavesAt = 2.35;

/** Where the teeth hold the photo. */
const grip = { u: 1, v: 0.55 };

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** One drawing of the dog and what it does to the photo. */
type Shot = Drawing & {
    number: number;
    x: number;
    /** Above the ground. */
    lift: number;
    angle: number;
    isFacingRight: boolean;
    /** From 0 to 1 while the photo is in its teeth. */
    force: number;
    isHolding: boolean;
    /** Angles of the photo while the dog thrashes it; its far end lags behind. */
    swing: { near: number; far: number; twist: number } | null;
};

/** Sizes of the scene in CSS pixels. */
type Layout = {
    ground: number;
    dog: number;
    /** The photo while the dog pulls it. */
    box: Rect;
};

/**
 * A cartoon dog runs in, sinks its teeth into the photo and tugs until it
 * snaps away, spins in the air and lands as the converted one.
 */
export class DogEffect implements ConversionEffect {
    readonly durations = { destroy: 3.9, hold: 1, rebuild: 3.1 };

    private readonly program = createMeshProgram(fragment);
    private readonly painter = new DogPainter();
    private clock = 0;
    private shot: Shot | null = null;
    private shotKey = '';
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, rect } = scene;
        const layout = layOut(scene);
        const shot = this.currentShot(scene, layout);
        const mouth = mouthOf(shot, layout);
        const shake = shot.isHolding
            ? {
                  x: (random(shot.number) - 0.5) * 16 * shot.force,
                  y: (random(shot.number + 0.5) - 0.5) * 12 * shot.force,
              }
            : { x: 0, y: 0 };

        context.save();
        context.translate(shake.x, shake.y);

        drawBar(context, rect);
        this.drawPhoto(scene, layout, shot, mouth);
        drawShadow(scene, shot, layout);
        this.painter.draw(context, shot, {
            x: shot.x,
            y: layout.ground - shot.lift,
            size: layout.dog,
            angle: shot.angle,
            isFacingRight: shot.isFacingRight,
        });

        context.restore();
    }

    dispose() {
        this.program.dispose();
        this.painter.dispose();
    }

    /** Time stands still between two drawings. */
    private currentShot(scene: Scene, layout: Layout): Shot {
        const { phase, elapsed, width, height } = scene;
        const isRebuilding = phase === 'rebuild';
        const time = isRebuilding ? elapsed : this.clock;
        const isWild = isRebuilding ? time < snapsAt : time >= bitesAt;
        const rate = isWild ? wildRate : calmRate;
        const number = Math.floor(time * rate + 0.001);
        const key = [isRebuilding, isWild, number, width, height].join();

        if (!this.shot || key !== this.shotKey) {
            const moment = number / rate;

            this.shotKey = key;
            this.shot = isRebuilding
                ? leavingShot(moment, number, scene, layout)
                : arrivingShot(moment, number, scene, layout);
        }

        return this.shot;
    }

    private drawPhoto(
        scene: Scene,
        layout: Layout,
        shot: Shot,
        mouth: { x: number; y: number },
    ) {
        const { context, width, height, rect, phase, elapsed } = scene;
        const { program } = this;
        const { box } = layout;
        const isFlying = phase === 'rebuild' && !shot.isHolding;
        const flight = isFlying ? between(elapsed, snapsAt, landsAt) : 0;
        const caught = isFlying
            ? 0
            : between(this.clock, bitesAt, bitesAt + 0.16);
        const looseness = isFlying
            ? 1 - between(elapsed, landsAt, landsAt + 0.3)
            : caught;
        const center = {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
        };
        const vertices: number[] = [];
        const camera = Math.max(rect.width, rect.height) * 2.4;
        const place = isFlying
            ? flyingPhoto(scene, layout, flight, elapsed - landsAt)
            : tuggedPhoto(
                  {
                      x: mix(rect.x, box.x, ease(caught)),
                      y: mix(rect.y, box.y, ease(caught)),
                      width: mix(rect.width, box.width, ease(caught)),
                      height: mix(rect.height, box.height, ease(caught)),
                  },
                  mouth,
                  shot,
                  caught,
              );

        aimCamera(program, scene, camera);
        program.setUniform('uConverted', flight > 0.45 ? 1 : 0);
        program.setUniform('uLoose', looseness);

        addPaper(vertices, (u, v) => {
            const { x, y, z } = place(u, v);

            return { x: x - center.x, y: y - center.y, z };
        });

        program.drawTriangles(vertices);

        context.drawImage(program.canvas, 0, 0, width, height);
    }
}

function layOut({ width, height, rect }: Scene): Layout {
    const ground = rect.y + rect.height + 1;
    const dog = Math.min(width * 0.37, height * 0.52);
    const scale = Math.min(
        (width * 0.4) / rect.width,
        (height * 0.62) / rect.height,
        1,
    );
    const box = { width: rect.width * scale, height: rect.height * scale };
    const left = Math.max((width - box.width - dog * 1.5) / 2, 26);

    return {
        ground,
        dog,
        box: { ...box, x: left, y: ground - 1 - box.height },
    };
}

function mouthOf({ pose, x, lift }: Shot, { ground, dog }: Layout) {
    const { mouth } = buildSkeleton(pose);

    return { x: x + mouth.x * dog, y: ground - lift - mouth.y * dog };
}

const quiet = {
    lift: 0,
    angle: 0,
    isFacingRight: false,
    force: 0,
    isHolding: false,
    swing: null,
};

function arrivingShot(
    time: number,
    number: number,
    scene: Scene,
    layout: Layout,
): Shot {
    const { dog, box } = layout;
    const standsAt = box.x + box.width + dog * 0.72;

    if (time >= bitesAt) {
        return tuggingShot(time - bitesAt, number, layout);
    }

    if (time < arrivedAt) {
        const stride = time * 3.4;

        return {
            ...quiet,
            pose: gallop(stride),
            eyes: 'open',
            number,
            x: mix(
                scene.width + dog * 0.8,
                standsAt,
                easeOut(time / arrivedAt),
            ),
            lift: Math.max(Math.sin(stride * Math.PI * 2), 0) * dog * 0.09,
        };
    }

    if (time < crouchesAt) {
        // It says hello to the viewer first.
        return {
            ...quiet,
            pose: {
                ...poses.standing,
                tail: number % 2 === 0 ? 1 : -1,
                headRoll: 0.16,
                headY: poses.standing.headY + (number % 2) * 0.015,
                ears: number % 4 === 0 ? -0.4 : -0.7,
            },
            eyes: time > 0.82 && time < 0.92 ? 'happy' : 'open',
            number,
            x: standsAt,
        };
    }

    if (time < leapsAt) {
        return {
            ...quiet,
            pose: {
                ...poses.crouching,
                hipsX:
                    poses.crouching.hipsX + (number % 2 === 0 ? 0.02 : -0.02),
                tail: number % 2 === 0 ? 1.4 : -1.4,
            },
            eyes: 'open',
            number,
            x: standsAt + dog * 0.05,
        };
    }

    const leap = between(time, leapsAt, bitesAt);

    return {
        ...quiet,
        pose: poses.leaping,
        eyes: 'open',
        number,
        x: standsAt - leap * dog * 0.2,
        lift: Math.sin(leap * Math.PI) * dog * 0.16,
    };
}

/** Pulls with all its weight, then thrashes the photo like a toy, in turns. */
function tuggingShot(time: number, number: number, { dog, box }: Layout): Shot {
    const part = (time % pullLasts) / pullLasts;
    const side = number % 2 === 0 ? 1 : -1;

    if (Math.floor(time / pullLasts) % 2 === 1) {
        return thrashingShot(number, side, dog, box);
    }

    // Every pull comes in jerks.
    const force = Math.min(
        ease(between(part, 0, 0.55)) * 0.85 + (side > 0 ? 0.15 : 0),
        1,
    );
    const braced = blendPoses(poses.tugging, poses.pulling, force);
    const pose: Pose = {
        ...braced,
        headYaw: braced.headYaw + side * 0.12,
        headRoll: side * 0.2,
        headY: braced.headY + side * 0.04,
        ears: side * 0.5,
        tail: side * 1.3,
        // The paws slip on the bar.
        hindFarX: braced.hindFarX + (number % 3) * 0.06,
        hindNearX: braced.hindNearX - (number % 3) * 0.06,
        hindNearY: number % 3 === 1 ? 0.07 : 0,
    };
    const pull = dog * (0.02 + 0.44 * force);

    return {
        ...quiet,
        pose,
        eyes: force > 0.6 ? 'squeezed' : 'open',
        number,
        x: box.x + box.width + pull - buildSkeleton(pose).mouth.x * dog,
        force,
        isHolding: true,
    };
}

function thrashingShot(
    number: number,
    side: number,
    dog: number,
    box: Rect,
): Shot {
    const swingAt = (drawing: number) =>
        drawing % 2 === 0
            ? 0.62 + random(drawing) * 0.35
            : -0.12 - random(drawing) * 0.2;
    const isUp = side > 0;
    const pose: Pose = {
        ...poses.tugging,
        headX: poses.tugging.headX + (isUp ? -0.03 : 0.05),
        headY: poses.tugging.headY + (isUp ? 0.16 : -0.02),
        headYaw: poses.tugging.headYaw + side * 0.16,
        headPitch: isUp ? 0.35 : -0.2,
        headRoll: side * 0.3,
        chestY: poses.tugging.chestY + (isUp ? 0.07 : -0.02),
        frontNearY: isUp ? 0.08 : 0,
        ears: -side,
        tail: side * 1.6,
    };

    return {
        ...quiet,
        pose,
        eyes: 'squeezed',
        number,
        x:
            box.x +
            box.width +
            dog * (0.12 + side * 0.07) -
            buildSkeleton(pose).mouth.x * dog,
        lift: isUp ? dog * 0.05 : 0,
        force: 1,
        isHolding: true,
        swing: {
            near: swingAt(number),
            far: swingAt(number - 1),
            twist: side * 0.55,
        },
    };
}

function leavingShot(
    time: number,
    number: number,
    scene: Scene,
    layout: Layout,
): Shot {
    const { dog, box } = layout;

    if (time < snapsAt) {
        const shot = tuggingShot(pullLasts * 0.6, number, layout);
        const pull = dog * 0.16 * ease(time / snapsAt);

        return { ...shot, x: shot.x + pull, eyes: 'squeezed', force: 1 };
    }

    const sitsAt = Math.min(
        box.x + box.width + dog * 0.95,
        scene.width - dog * 0.42,
    );
    const tumble = between(time, snapsAt, snapsAt + 0.42);

    if (tumble < 1) {
        return {
            ...quiet,
            pose: poses.tumbling,
            eyes: 'squeezed',
            number,
            x: mix(sitsAt - dog * 0.12, sitsAt, tumble),
            lift: Math.sin(tumble * Math.PI) * dog * 0.22,
            angle: 0.35 * (1 - tumble),
        };
    }

    if (time < leavesAt) {
        const isWatching = time < landsAt + 0.05;

        return {
            ...quiet,
            pose: {
                ...poses.sitting,
                headYaw: isWatching ? 0.35 : poses.sitting.headYaw,
                headPitch: isWatching ? 0.3 : 0,
                headRoll: isWatching ? 0 : -0.14,
                jaw: isWatching ? 0.2 : 0.8,
                tongue: isWatching ? 0 : 1,
                lookX: isWatching ? 0.6 : 0,
                lookY: isWatching ? 0.6 : 0,
                headY: poses.sitting.headY + (number % 2) * 0.012,
                tail: number % 2 === 0 ? 1.5 : -1.5,
            },
            eyes: chooseEyes(isWatching),
            number,
            x: sitsAt,
        };
    }

    const stride = (time - leavesAt) * 3.4;

    return {
        ...quiet,
        pose: gallop(stride),
        eyes: 'happy',
        number,
        x: mix(
            sitsAt,
            scene.width + dog * 1.1,
            between(time, leavesAt, leavesAt + 0.62) ** 1.4,
        ),
        lift: Math.max(Math.sin(stride * Math.PI * 2), 0) * dog * 0.09,
        isFacingRight: true,
    };
}

function chooseEyes(isWatching: boolean): Eyes {
    return isWatching ? 'open' : 'happy';
}

type Place = (u: number, v: number) => Vector;

/** The photo stretches towards the teeth, where it is squeezed into folds. */
function tuggedPhoto(
    rect: Rect,
    mouth: { x: number; y: number },
    { force, isHolding, number, swing }: Shot,
    caught: number,
): Place {
    if (!isHolding) {
        return (u, v) => ({
            x: rect.x + u * rect.width,
            y: rect.y + v * rect.height,
            z: 0,
        });
    }

    const size = Math.sqrt(rect.width * rect.height);
    const floor = rect.y + rect.height;
    const pull = {
        x: mouth.x - (rect.x + grip.u * rect.width),
        y: mouth.y - (rect.y + grip.v * rect.height),
    };

    return (u, v) => {
        const across = (u - grip.u) * rect.width;
        const down = (v - grip.v) * rect.height;
        const distance = Math.hypot(across, down) / size;
        const near = Math.exp(-((distance / 0.3) ** 1.2));
        // Squeezed towards the teeth, the more the harder it is pulled.
        const squeeze = 1 - (0.5 * near + 0.3 * force * u ** 2) * caught;
        const folds =
            Math.sin(Math.atan2(down, -across) * 10 + number * 1.7) *
            Math.exp(-distance * 1.8) *
            Math.min(distance * 5, 1);
        const wave = Math.sin(u * 6 + number * 2.3 + v * 1.5) * (1 - near);
        const depth = (folds * 0.1 + wave * 0.07) * size * caught;

        if (swing) {
            const far = 1 - u;
            const point = rotate(
                { x: across, y: down * squeeze, z: depth },
                xAxis,
                swing.twist * (0.4 + far),
            );
            const turned = rotate(
                point,
                zAxis,
                mix(swing.near, swing.far, far ** 1.4 * 0.75),
            );

            return {
                x: mouth.x + turned.x,
                // What would go through the floor lies on it.
                y: Math.min(mouth.y + turned.y, floor),
                z: turned.z,
            };
        }

        const weight = (0.5 * u ** 1.5 + 0.5 * near) * caught;

        return {
            x: rect.x + u * rect.width + pull.x * weight,
            y: Math.min(
                rect.y +
                    grip.v * rect.height +
                    down * squeeze +
                    pull.y * weight +
                    wave * u * size * 0.05 * force * caught,
                floor,
            ),
            z: depth * (0.3 + force * 0.7),
        };
    };
}

/** It turns over in the air and lands where the photo stood. */
function flyingPhoto(
    { rect, height }: Scene,
    { box }: Layout,
    flight: number,
    sinceLanding: number,
): Place {
    const t = ease(flight);
    const size = mix(box.width / rect.width, 1, t);
    const arc = Math.sin(flight * Math.PI);
    const center = {
        x: mix(box.x + box.width / 2, rect.x + rect.width / 2, t),
        y:
            mix(box.y + box.height / 2, rect.y + rect.height / 2, t) -
            arc * height * 0.04,
    };
    const squash =
        sinceLanding > 0
            ? Math.exp(-sinceLanding * 9) * Math.sin(sinceLanding * 26) * 0.09
            : 0;
    const flap = Math.exp(-flight * 7);

    return (u, v) => {
        const point = {
            x: (u - 0.5) * rect.width * size * (1 + squash * 0.4),
            y: (v - 0.5) * rect.height * size,
            z:
                Math.sin(u * 8 - flight * 20) *
                flap *
                Math.min(rect.width, rect.height) *
                0.05,
        };
        const turned = rotate(
            rotate(rotate(point, yAxis, t * Math.PI * 2), xAxis, arc * 0.5),
            zAxis,
            -arc * 0.45,
        );
        const floor = rect.y + rect.height;
        const y = center.y + turned.y;

        return {
            x: center.x + turned.x,
            y: floor - (floor - y) * (1 - squash),
            z: turned.z,
        };
    };
}

function drawShadow(
    { context }: Scene,
    { x, lift }: Shot,
    { ground, dog }: Layout,
) {
    context.save();
    context.fillStyle = 'rgb(19 13 28 / 0.34)';
    context.beginPath();
    context.ellipse(
        x,
        ground + dog * 0.02,
        dog * 0.42 * (1 - (lift / dog) * 1.4),
        dog * 0.035,
        0,
        0,
        Math.PI * 2,
    );
    context.fill();
    context.restore();
}
