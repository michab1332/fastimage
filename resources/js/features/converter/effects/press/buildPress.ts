import { circle, loft, pushVertex } from '../solids';
import type { Vector } from '../vector';

/** What a triangle shows; the shader gets these numbers. */
export const surfaces = { photo: 0, steel: 1, stripes: 2, chrome: 3 };

type Box = { from: Vector; to: Vector };

const cylinder = loft(
    circle(24),
    [
        [0, 1],
        [1, 1],
    ],
    true,
);

/** Stripes are painted only on the front, where they are measured in pixels. */
export function addBox(vertices: number[], { from, to }: Box, surface: number) {
    const size = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const add = (
        origin: Vector,
        across: Vector,
        down: Vector,
        normal: Vector,
    ) => {
        const isStriped = surface === surfaces.stripes && normal.z > 0;
        const width = isStriped ? Math.hypot(across.x, across.y, across.z) : 1;
        const height = isStriped ? Math.hypot(down.x, down.y, down.z) : 1;

        for (const [u, v] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
        ] as const) {
            pushVertex(
                vertices,
                {
                    x: origin.x + across.x * u + down.x * v,
                    y: origin.y + across.y * u + down.y * v,
                    z: origin.z + across.z * u + down.z * v,
                },
                normal,
                u * width,
                v * height,
                isStriped ? surfaces.stripes : surfaces.steel,
            );
        }
    };
    const right = { x: size.x, y: 0, z: 0 };
    const down = { x: 0, y: size.y, z: 0 };
    const back = { x: 0, y: 0, z: -size.z };
    const near = { x: from.x, y: from.y, z: to.z };

    add(near, right, down, { x: 0, y: 0, z: 1 });
    add(near, right, back, { x: 0, y: -1, z: 0 });
    add({ ...near, y: to.y }, right, back, { x: 0, y: 1, z: 0 });
    add(near, back, down, { x: -1, y: 0, z: 0 });
    add({ ...near, x: to.x }, back, down, { x: 1, y: 0, z: 0 });
}

/** A round rod that starts at `start` and runs along x or y. */
export function addRod(
    vertices: number[],
    start: Vector,
    radius: number,
    length: number,
    axis: 'x' | 'y',
    surface: number,
) {
    const turn = ({ x, y, z }: Vector): Vector =>
        axis === 'y' ? { x, y: z, z: y } : { x: z, y: x, z: y };

    for (const { position, normal, u, v } of cylinder) {
        const point = turn({
            x: position.x * radius,
            y: position.y * radius,
            z: position.z * length,
        });

        pushVertex(
            vertices,
            {
                x: start.x + point.x,
                y: start.y + point.y,
                z: start.z + point.z,
            },
            turn(normal),
            u,
            v,
            surface,
        );
    }
}
