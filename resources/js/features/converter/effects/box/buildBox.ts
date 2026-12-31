import { random } from '../easing';
import { rotate } from '../vector';
import type { Vector } from '../vector';

export type Panel = {
    name: 'front' | 'back' | 'left' | 'right' | 'bottom' | 'flap';
    /** Whether it covers what is in the box. */
    isInFront: boolean;
    place: (u: number, v: number) => Vector;
};

export type Box = {
    width: number;
    height: number;
    depth: number;
    /** 0 for a flat photo, 1 for a box that stands at an angle. */
    folded: number;
    /** How far the flaps are open, in radians. */
    flaps: number;
    /** How far the sides stick out, in CSS pixels. */
    bulge: number;
    /** Something inside pushes here; `u` and `v` go from 0 to 1. */
    push: { u: number; v: number; force: number };
    /** Seconds since it burst; 0 before. */
    burst: number;
};

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };

const turn = 0.42;
const tilt = 0.3;

/** Panels of an open box; its front bottom edge stands at the origin. */
export function buildBox(box: Box): Panel[] {
    const { width, height, bulge, push, folded } = box;
    const depth = box.depth * folded;
    const flap = height * 0.42 * folded;
    const swell = (u: number, v: number) =>
        bulge *
        Math.sin(u * Math.PI) *
        Math.sin(Math.min(v * 1.2, 1) * Math.PI);
    const dent = (u: number, v: number) =>
        push.force *
        Math.exp(-(((u - push.u) / 0.16) ** 2 + ((v - push.v) / 0.2) ** 2));
    const out = (v: number) => Math.sin(box.flaps) * flap * v;
    const up = (v: number) => -height + Math.cos(box.flaps) * -flap * v;

    // y goes down here, as on the stage, and the box is centered on z.
    const panels: (Panel & { away: Vector })[] = [
        {
            name: 'back',
            isInFront: false,
            away: { x: -0.3, y: -0.9, z: -1 },
            place: (u, v) => ({
                x: (u - 0.5) * width,
                y: (v - 1) * height,
                z: -depth / 2 - swell(u, v),
            }),
        },
        {
            name: 'left',
            isInFront: false,
            away: { x: -1.2, y: -0.7, z: 0 },
            place: (u, v) => ({
                x: -width / 2 - swell(u, v),
                y: (v - 1) * height,
                z: (u - 0.5) * depth,
            }),
        },
        {
            name: 'flap',
            isInFront: false,
            away: { x: 0.2, y: -1.4, z: -0.6 },
            place: (u, v) => ({
                x: (u - 0.5) * width * (1 - v * 0.08),
                y: up(v),
                z: -depth / 2 - out(v),
            }),
        },
        {
            name: 'flap',
            isInFront: false,
            away: { x: -1, y: -1.2, z: 0 },
            place: (u, v) => ({
                x: -width / 2 - out(v),
                y: up(v),
                z: (u - 0.5) * depth * (1 - v * 0.08),
            }),
        },
        {
            name: 'right',
            isInFront: true,
            away: { x: 1.2, y: -0.8, z: 0.2 },
            place: (u, v) => ({
                x: width / 2 + swell(u, v) + dent(1 - u, v) * 0.6,
                y: (v - 1) * height,
                z: (0.5 - u) * depth,
            }),
        },
        {
            name: 'front',
            isInFront: true,
            away: { x: 0, y: 0, z: 0 },
            place: (u, v) => ({
                x: (u - 0.5) * width,
                y: (v - 1) * height,
                z: depth / 2 + swell(u, v) + dent(u, v),
            }),
        },
        {
            name: 'flap',
            isInFront: true,
            away: { x: 1.3, y: -1.1, z: 0 },
            place: (u, v) => ({
                x: width / 2 + out(v),
                y: up(v),
                z: (0.5 - u) * depth * (1 - v * 0.08),
            }),
        },
    ];

    return panels.map(({ away, place, ...panel }, index) => ({
        ...panel,
        place: (u, v) => {
            let point = place(u, v);

            if (box.burst > 0) {
                const middle = place(0.5, 0.5);
                const spin = box.burst * (5 + random(index) * 6);
                const around = {
                    x: point.x - middle.x,
                    y: point.y - middle.y,
                    z: point.z - middle.z,
                };
                const spun = rotate(
                    rotate(around, xAxis, spin),
                    yAxis,
                    spin * (random(index + 0.5) - 0.5),
                );
                const reach = height * 4.2 * box.burst;

                point = {
                    x: middle.x + spun.x + away.x * reach,
                    y:
                        middle.y +
                        spun.y +
                        away.y * reach +
                        height * 13 * box.burst ** 2,
                    z: middle.z + spun.z + away.z * reach * 0.4,
                };
            }

            const turned = rotate(point, yAxis, -turn * folded);
            const tilted = rotate(turned, xAxis, -tilt * folded);

            // The nearest corner stays on the bar.
            const corner =
                (depth / 2) * Math.cos(turn * folded) +
                (width / 2) * Math.sin(turn * folded);

            return {
                x: tilted.x,
                y: tilted.y - Math.sin(tilt * folded) * corner,
                z: tilted.z - Math.cos(tilt * folded) * corner,
            };
        },
    }));
}
