import { random } from '../easing';
import { pushVertex } from '../solids';
import type { Vector } from '../vector';
import { surfaces } from './buildPress';

export type Crush = {
    /** Size of the flat photo. */
    width: number;
    height: number;
    /** The room the press leaves for it. */
    roomX: number;
    roomY: number;
    /** 0 for a sheet, 1 for a closed block of the size of that room. */
    wrapped: number;
    /** Depth of the block. */
    depth: number;
    /** 0 for a smooth sheet, 1 for a badly crumpled one. */
    crumpled: number;
};

const cells = 28;
const folds = 7;

/** Up and down in straight lines, from -1 to 1. */
const zigzag = (value: number) => Math.abs((((value % 1) + 1) % 1) * 4 - 2) - 1;

/** Squeezed paper keeps its length, so what it loses in height goes into depth. */
const foldDepth = (length: number, room: number) =>
    Math.sqrt(Math.max(length ** 2 - room ** 2, 0)) / folds / 4;

/** The middle of the sheet is the front of the block, the rest goes around it. */
function onBlock(u: number, v: number, depth: number): Vector {
    const far = Math.max(Math.abs(u), Math.abs(v)) * 2;
    const x = far === 0 ? 0 : u / far;
    const y = far === 0 ? 0 : v / far;

    if (far < 0.5) {
        return { x: x * far * 2, y: y * far * 2, z: depth / 2 };
    }

    if (far < 0.85) {
        return { x, y, z: depth / 2 - ((far - 0.5) / 0.35) * depth };
    }

    const inwards = 1 - ((far - 0.85) / 0.15) * 0.9;

    return { x: x * inwards, y: y * inwards, z: -depth / 2 };
}

/** `place` moves a point from the middle of the block to the stage. */
export function addCrushedSheet(
    vertices: number[],
    crush: Crush,
    place: (point: Vector) => Vector,
) {
    const { width, height, roomX, roomY, wrapped, depth, crumpled } = crush;
    const foldX = foldDepth(width, roomX) * (1 - wrapped);
    const foldY = foldDepth(height, roomY) * (1 - wrapped);
    const jitter = (Math.min(roomX, roomY) / cells) * 1.5 * crumpled;
    const points: Vector[] = [];

    for (let row = 0; row <= cells; row++) {
        for (let column = 0; column <= cells; column++) {
            const u = column / cells - 0.5;
            const v = row / cells - 0.5;
            const seed = row * 57 + column;
            const block = onBlock(u, v, depth);
            const mix = (flat: number, folded: number) =>
                flat + (folded - flat) * wrapped;

            points.push(
                place({
                    x: mix(u, block.x) * roomX + (random(seed) - 0.5) * jitter,
                    y:
                        mix(v, block.y) * roomY +
                        (random(seed + 0.3) - 0.5) * jitter,
                    z:
                        mix(
                            zigzag(v * folds + u * 0.7) * foldY +
                                zigzag(u * folds - v * 0.6) * foldX,
                            block.z,
                        ) +
                        (random(seed + 0.6) - 0.5) * jitter * 1.8,
                }),
            );
        }
    }

    const at = (row: number, column: number) =>
        points[row * (cells + 1) + column]!;

    for (let row = 0; row < cells; row++) {
        for (let column = 0; column < cells; column++) {
            const corners = [
                [row, column],
                [row, column + 1],
                [row + 1, column + 1],
                [row + 1, column],
            ] as const;

            // The diagonal alternates, or all creases would run the same way.
            for (const triangle of (row + column) % 2 === 0
                ? [
                      [0, 1, 2],
                      [0, 2, 3],
                  ]
                : [
                      [0, 1, 3],
                      [1, 2, 3],
                  ]) {
                const [a, b, c] = triangle.map((index) => corners[index]!);
                const normal = facing(at(...a!), at(...b!), at(...c!));

                for (const [pointRow, pointColumn] of [a!, b!, c!]) {
                    pushVertex(
                        vertices,
                        at(pointRow, pointColumn),
                        normal,
                        pointColumn / cells,
                        pointRow / cells,
                        surfaces.photo,
                    );
                }
            }
        }
    }
}

/** Every small triangle is flat, which makes the creases sharp. */
function facing(a: Vector, b: Vector, c: Vector): Vector {
    const first = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const second = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
    const normal = {
        x: first.y * second.z - first.z * second.y,
        y: first.z * second.x - first.x * second.z,
        z: first.x * second.y - first.y * second.x,
    };
    const length = Math.hypot(normal.x, normal.y, normal.z) || 1;
    // Both sides of the paper look the same, so the normal faces the viewer.
    const sign = (normal.z < 0 ? -1 : 1) / length;

    return { x: normal.x * sign, y: normal.y * sign, z: normal.z * sign };
}
