import type { Vector } from '../vector';

/** A flat tile of the shell; all points lie on a ball of radius 1. */
export type Plate = { center: Vector; corners: Vector[] };

const golden = (1 + Math.sqrt(5)) / 2;

const add = (a: Vector, b: Vector): Vector => ({
    x: a.x + b.x,
    y: a.y + b.y,
    z: a.z + b.z,
});
const times = ({ x, y, z }: Vector, factor: number): Vector => ({
    x: x * factor,
    y: y * factor,
    z: z * factor,
});
const dot = (a: Vector, b: Vector) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vector, b: Vector): Vector => ({
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
});
const normalize = (vector: Vector) =>
    times(vector, 1 / Math.sqrt(dot(vector, vector)));

const icosahedron = [-1, 1].flatMap((one) =>
    [-golden, golden].flatMap((long): Vector[] => [
        { x: 0, y: one, z: long },
        { x: one, y: long, z: 0 },
        { x: long, y: 0, z: one },
    ]),
);

/** Two corners of an icosahedron with an edge between them lie 2 apart. */
const areJoined = (a: Vector, b: Vector) =>
    Math.abs(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) - 2) < 0.01;

function triangles(): [Vector, Vector, Vector][] {
    return icosahedron.flatMap((a, first) =>
        icosahedron.flatMap((b, second) =>
            icosahedron
                .filter(
                    (c, third) =>
                        first < second &&
                        second < third &&
                        areJoined(a, b) &&
                        areJoined(b, c) &&
                        areJoined(a, c),
                )
                .map((c): [Vector, Vector, Vector] => [a, b, c]),
        ),
    );
}

/**
 * Covers a ball with hexagons and the 12 pentagons it cannot do without: it
 * splits an icosahedron into small triangles and puts a plate on each corner.
 */
export function buildShell(splits: number): Plate[] {
    const plates = new Map<string, Plate>();

    for (const [a, b, c] of triangles()) {
        const at = (i: number, j: number) =>
            times(
                add(add(times(a, splits - i - j), times(b, i)), times(c, j)),
                1 / splits,
            );
        const addTriangle = (...corners: Vector[]) => {
            const middle = normalize(corners.reduce(add));

            for (const corner of corners) {
                const { x, y, z } = corner;
                const key = [x, y, z]
                    .map((value) => Math.round(value * 1000) || 0)
                    .join();
                const plate = plates.get(key) ?? {
                    center: normalize(corner),
                    corners: [],
                };

                plate.corners.push(middle);
                plates.set(key, plate);
            }
        };

        for (let i = 0; i < splits; i++) {
            for (let j = 0; j < splits - i; j++) {
                addTriangle(at(i, j), at(i + 1, j), at(i, j + 1));

                if (i + j < splits - 1) {
                    addTriangle(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
                }
            }
        }
    }

    return [...plates.values()].map(sortCorners);
}

/** Puts the corners in order around the center. */
function sortCorners({ center, corners }: Plate): Plate {
    const side = normalize(
        cross(
            center,
            Math.abs(center.y) < 0.9
                ? { x: 0, y: 1, z: 0 }
                : { x: 1, y: 0, z: 0 },
        ),
    );
    const up = cross(center, side);
    const angle = (point: Vector) =>
        Math.atan2(dot(point, up), dot(point, side));

    return {
        center,
        corners: corners.toSorted((a, b) => angle(a) - angle(b)),
    };
}
