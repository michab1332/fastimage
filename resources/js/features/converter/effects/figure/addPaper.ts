import { pushVertex } from '../solids';
import type { Vector } from '../vector';

type Sheet = {
    /** More cells make smoother folds. */
    cells?: number;
    /** 0 for the photo and 1 for cardboard. */
    material?: number;
};

/** Adds a sheet as a grid; `place` tells where a point of the photo is. */
export function addPaper(
    vertices: number[],
    place: (u: number, v: number) => Vector,
    { cells = 26, material = 0 }: Sheet = {},
) {
    const points = Array.from({ length: (cells + 1) ** 2 }, (_, index) =>
        place(
            (index % (cells + 1)) / cells,
            Math.floor(index / (cells + 1)) / cells,
        ),
    );
    const at = (column: number, row: number) =>
        points[
            Math.min(Math.max(row, 0), cells) * (cells + 1) +
                Math.min(Math.max(column, 0), cells)
        ]!;
    const normals = points.map((_, index) => {
        const column = index % (cells + 1);
        const row = Math.floor(index / (cells + 1));

        return facing(
            at(column - 1, row),
            at(column + 1, row),
            at(column, row - 1),
            at(column, row + 1),
        );
    });

    for (let row = 0; row < cells; row++) {
        for (let column = 0; column < cells; column++) {
            for (const [right, down] of [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
                [1, 1],
                [0, 1],
            ] as const) {
                const index = (row + down) * (cells + 1) + column + right;

                pushVertex(
                    vertices,
                    points[index]!,
                    normals[index]!,
                    (column + right) / cells,
                    (row + down) / cells,
                    material,
                );
            }
        }
    }
}

function facing(left: Vector, right: Vector, up: Vector, down: Vector): Vector {
    const across = {
        x: right.x - left.x,
        y: right.y - left.y,
        z: right.z - left.z,
    };
    const along = { x: down.x - up.x, y: down.y - up.y, z: down.z - up.z };
    const normal = {
        x: across.y * along.z - across.z * along.y,
        y: across.z * along.x - across.x * along.z,
        z: across.x * along.y - across.y * along.x,
    };
    const length = Math.hypot(normal.x, normal.y, normal.z) || 1;

    return { x: normal.x / length, y: normal.y / length, z: normal.z / length };
}
