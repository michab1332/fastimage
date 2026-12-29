import { barHeight, drawBar } from '../bar';
import { between, ease, easeOut, easeOutBack, random } from '../easing';
import { aimCamera, createMeshProgram } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { addBox, addRod, surfaces } from './buildPress';
import { addCrushedSheet } from './crushSheet';
import fragment from './press.frag.glsl?raw';

/** Moments of the first phase, in seconds. */
const touchesAt = 0.55;
const flattenedAt = 1.75;
const jawsTouchAt = 1.65;
const closedAt = 2.55;
const slamAt = 3.1;
/** One stroke while waiting: up, down and a moment of rest. */
const strokeLasts = 1.15;
const strokeHitsAt = 0.85;
/** Moments of the last phase, from 0 to 1. */
const lastSlamAt = 0.07;
const jumpsAt = 0.42;
const landsAt = 0.9;

const yAxis = { x: 0, y: 1, z: 0 };

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** Where the parts of the machine are, measured from the middle of the photo. */
type Machine = {
    /** The lower side of the upper plate. */
    head: number;
    /** From the middle to the inner side of each jaw. */
    jaws: number;
    /** The space left for the photo. */
    roomX: number;
    roomY: number;
    wrapped: number;
    /** Seconds since the last blow; negative before the first one. */
    sinceSlam: number;
    slam: number;
};

/**
 * A hydraulic press squeezes the photo into a small block, keeps hitting it,
 * and lets it spring open as the converted photo.
 */
export class PressEffect implements ConversionEffect {
    readonly durations = {
        destroy: slamAt + strokeLasts - strokeHitsAt,
        hold: strokeLasts,
        rebuild: 3,
    };

    private readonly program = createMeshProgram(fragment);
    private clock = 0;
    /** How high the upper plate was when the waiting ended. */
    private lastLift = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ phase, elapsed, result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase === 'hold') {
            this.lastLift = liftAt(elapsed);
        }

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, progress } = scene;
        const { program } = this;
        const block = blockSize(scene);
        const machine = this.machine(scene, block);
        const { sinceSlam } = machine;
        const isConverted = phase === 'rebuild' && progress > lastSlamAt;
        const shake =
            sinceSlam < 0
                ? 0
                : Math.exp(-sinceSlam * 9) * Math.sin(sinceSlam * 60) * 5;
        const vertices: number[] = [];

        aimCamera(program, scene, Math.max(rect.width, rect.height) * 2.4);
        program.setUniform('uTime', this.clock);
        program.setUniform('uCrushed', machine.wrapped);
        program.setUniform('uConverted', isConverted ? 1 : 0);
        program.setUniform(
            'uHeat',
            machine.wrapped *
                (sinceSlam < 0 ? 0 : 0.12 + 0.9 * Math.exp(-sinceSlam * 2.6)) *
                (phase === 'rebuild' ? 1 - between(progress, 0.2, 0.6) : 1),
        );

        this.addPhoto(vertices, scene, machine, block);
        addHead(vertices, scene, machine, block);
        addJaws(vertices, scene, machine, block);
        program.drawTriangles(vertices);

        context.save();
        context.translate(0, shake);
        drawBar(context, rect);
        context.drawImage(program.canvas, 0, 0, width, height);

        if (sinceSlam >= 0) {
            drawSparks(scene, machine, block);
        }

        context.restore();
    }

    dispose() {
        this.program.dispose();
    }

    private machine(scene: Scene, block: number): Machine {
        const { rect, phase, elapsed, progress } = scene;
        const top = -rect.height / 2;
        const bottom = rect.height / 2;
        // Both start outside of the stage.
        const headAway = -(rect.y + rect.height / 2) - block * 0.5;
        const jawsAway = scene.width / 2 + block * 0.4;
        const jawsNear = rect.width / 2 + 4;

        if (phase === 'destroy' && elapsed < slamAt) {
            const flattened = strain(between(elapsed, touchesAt, flattenedAt));
            const closed = strain(between(elapsed, jawsTouchAt, closedAt));
            const lift = liftAt(elapsed - slamAt + strokeHitsAt);
            const roomY = mix(rect.height, block, flattened);

            return {
                head:
                    elapsed < touchesAt
                        ? mix(
                              headAway,
                              top,
                              ease(between(elapsed, 0, touchesAt)),
                          )
                        : bottom - roomY - lift * block * 0.4,
                jaws:
                    elapsed < jawsTouchAt
                        ? mix(
                              jawsAway,
                              jawsNear,
                              ease(between(elapsed, 1, jawsTouchAt)),
                          )
                        : mix(jawsNear, block / 2, closed),
                roomX: mix(rect.width, block, closed),
                roomY: roomY * (1 + lift * 0.08),
                wrapped: ease(closed),
                sinceSlam: -1,
                slam: 0,
            };
        }

        const pressed: Machine = {
            head: bottom - block,
            jaws: block / 2,
            roomX: block,
            roomY: block,
            wrapped: 1,
            sinceSlam: 0,
            slam: 0,
        };

        if (phase !== 'rebuild') {
            const time =
                phase === 'destroy' ? elapsed - slamAt + strokeHitsAt : elapsed;
            const stroke = time % strokeLasts;
            const isAfter = stroke >= strokeHitsAt;
            const lift = phase === 'destroy' ? 0 : liftAt(elapsed);

            return {
                ...pressed,
                head: pressed.head - lift * block * 0.4,
                roomY: block * (1 + lift * 0.08),
                sinceSlam: isAfter
                    ? stroke - strokeHitsAt
                    : stroke + strokeLasts - strokeHitsAt,
                slam: Math.floor(time / strokeLasts) + (isAfter ? 1 : 0),
            };
        }

        const seconds = elapsed - lastSlamAt * this.durations.rebuild;
        const lift =
            this.lastLift * (1 - between(progress, 0, lastSlamAt) ** 2);
        const opened = ease(between(progress, 0.16, 0.42));
        const unfolded = between(progress, 0.5, landsAt);

        return {
            head: mix(
                pressed.head - lift * block * 0.4,
                headAway,
                ease(between(progress, 0.12, 0.36)),
            ),
            jaws: mix(pressed.jaws, jawsAway, opened),
            roomX: mix(block, rect.width, easeOutBack(unfolded)),
            roomY: mix(
                block * (1 + lift * 0.08),
                rect.height,
                easeOutBack(unfolded),
            ),
            wrapped: 1 - easeOut(between(unfolded, 0, 0.62)),
            sinceSlam: seconds,
            slam: 99,
        };
    }

    private addPhoto(
        vertices: number[],
        scene: Scene,
        machine: Machine,
        block: number,
    ) {
        const { rect, phase, progress, elapsed } = scene;
        const { roomX, roomY, wrapped } = machine;
        const isRebuilding = phase === 'rebuild';
        const flight = isRebuilding ? between(progress, jumpsAt, landsAt) : 0;
        const restless = isRebuilding
            ? between(progress, 0.24, 0.4) * (1 - between(progress, 0.4, 0.44))
            : 0;
        const spin =
            ease(between(flight, 0, 0.8)) * Math.PI * 2 +
            Math.sin(elapsed * 46) * 0.09 * restless;
        const jump = Math.sin(Math.min(flight * 1.15, 1) * Math.PI);
        const standing = (rect.height - roomY) / 2;
        const middle = {
            x: Math.sin(elapsed * 61) * 2.5 * restless,
            // It may jump only as high as the finished photo reaches.
            y: Math.max(standing - jump * rect.height * 0.3, -standing - 6),
        };
        const squeezed = 1 - Math.min(roomY / rect.height, 1);

        addCrushedSheet(
            vertices,
            {
                width: rect.width,
                height: rect.height,
                roomX,
                roomY,
                wrapped,
                depth: block * 0.8,
                crumpled: isRebuilding
                    ? 1 - ease(between(flight, 0.05, 0.9))
                    : Math.max(ease(between(squeezed, 0, 0.5)), wrapped),
            },
            (point): Vector => {
                const turned = spin === 0 ? point : rotate(point, yAxis, spin);

                return {
                    x: turned.x + middle.x,
                    y: turned.y + middle.y,
                    z: turned.z,
                };
            },
        );
    }
}

/** Hydraulics push evenly, with a few jerks when something gives way. */
function strain(t: number): number {
    const jerks = Math.sin(t * Math.PI * 6) * 0.022 * Math.sin(t * Math.PI);

    return ease(t) * 0.6 + t * 0.4 + jerks;
}

/** How high the plate is in the course of a stroke: 0 at the block, 1 on top. */
function liftAt(time: number): number {
    const stroke = time % strokeLasts;

    if (stroke < 0) {
        return 0;
    }

    return (
        ease(between(stroke, 0.3, 0.68)) *
        (1 - between(stroke, 0.7, strokeHitsAt) ** 2)
    );
}

/** The side of the block, small enough for flat and narrow photos too. */
function blockSize({ width, height, rect }: Scene): number {
    return Math.min(
        Math.min(width, height) * 0.32,
        rect.height * 0.8,
        rect.width * 1.1,
    );
}

function addHead(
    vertices: number[],
    { rect }: Scene,
    { head }: Machine,
    block: number,
) {
    const half = rect.width / 2 + 14;
    const deep = block * 0.62;
    const band = block * 0.15;
    const tall = block * 0.42;
    const radius = Math.min(block * 0.26, half * 0.7);

    addBox(
        vertices,
        {
            from: { x: -half, y: head - band, z: -deep },
            to: { x: half, y: head, z: deep },
        },
        surfaces.stripes,
    );
    addBox(
        vertices,
        {
            from: { x: -half, y: head - tall, z: -deep * 0.94 },
            to: { x: half, y: head - band, z: deep * 0.94 },
        },
        surfaces.steel,
    );
    addBox(
        vertices,
        {
            from: {
                x: -radius * 1.5,
                y: head - tall - block * 0.12,
                z: -radius * 1.5,
            },
            to: { x: radius * 1.5, y: head - tall, z: radius * 1.5 },
        },
        surfaces.steel,
    );
    addRod(
        vertices,
        { x: 0, y: head - tall - block * 0.12, z: 0 },
        radius,
        -3000,
        'y',
        surfaces.chrome,
    );
}

function addJaws(
    vertices: number[],
    { rect }: Scene,
    { jaws }: Machine,
    block: number,
) {
    const deep = block * 0.52;
    const bottom = rect.height / 2;
    const top = bottom - block * 0.93;
    const band = block * 0.12;
    const thick = block * 0.3;

    for (const side of [-1, 1]) {
        const slab = (from: number, to: number, surface: number, z: number) =>
            addBox(
                vertices,
                {
                    from: {
                        x: Math.min(side * from, side * to),
                        y: top,
                        z: -z,
                    },
                    to: {
                        x: Math.max(side * from, side * to),
                        y: bottom,
                        z,
                    },
                },
                surface,
            );

        slab(jaws, jaws + band, surfaces.stripes, deep);
        slab(jaws + band, jaws + thick, surfaces.steel, deep * 0.94);
        addRod(
            vertices,
            { x: side * (jaws + thick), y: (top + bottom) / 2, z: 0 },
            block * 0.17,
            side * 3000,
            'x',
            surfaces.chrome,
        );
    }
}

/** Glowing splinters fly out from under the plate. */
function drawSparks(
    { context, rect }: Scene,
    { sinceSlam, slam }: Machine,
    block: number,
) {
    const life = 0.55;

    if (sinceSlam > life) {
        return;
    }

    const x = rect.x + rect.width / 2;
    const y = rect.y + rect.height + barHeight / 2 - block;

    context.save();
    context.lineCap = 'round';

    for (let index = 0; index < 34; index++) {
        const seed = slam * 53 + index;
        const side = index % 2 === 0 ? -1 : 1;
        const speed = block * (2.2 + random(seed) * 4.2);
        const angle = -0.75 + random(seed + 0.2) * 1.1;
        const at = (time: number) => ({
            x: x + side * (block * 0.5 + Math.cos(angle) * speed * time),
            y: y + Math.sin(angle) * speed * time + block * 7 * time ** 2,
        });
        const tail = at(Math.max(sinceSlam - 0.03, 0));
        const tip = at(sinceSlam);
        const fade = 1 - sinceSlam / (life * (0.5 + random(seed + 0.4) * 0.5));

        if (fade <= 0) {
            continue;
        }

        for (const [color, width] of [
            [`rgb(230 84 12 / ${fade})`, 4],
            [`rgb(255 236 170 / ${fade})`, 1.6],
        ] as const) {
            context.strokeStyle = color;
            context.lineWidth = width;
            context.beginPath();
            context.moveTo(tail.x, tail.y);
            context.lineTo(tip.x, tip.y);
            context.stroke();
        }
    }

    context.restore();
}
