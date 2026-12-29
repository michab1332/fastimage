import { circle, loft } from '../solids';
import type { Vertex } from '../solids';
import type { Vector } from '../vector';

/** The photo as it looks in another dimension: a solid with eyes. */
export type Visitor = {
    body: Vertex[];
    eyes: { position: Vector; size: number }[];
};

const roundSides = 28;
const square = [
    { x: 1, y: -1 },
    { x: 1, y: 1 },
    { x: -1, y: 1 },
    { x: -1, y: -1 },
];

const ball = loft(
    circle(roundSides),
    Array.from({ length: 15 }, (_, step): [number, number] => {
        const angle = (step / 14) * Math.PI;

        return [-Math.cos(angle), Math.sin(angle)];
    }),
    true,
);

/** A small ball for eyes and drops. */
export const drop = loft(
    circle(22),
    Array.from({ length: 12 }, (_, step): [number, number] => {
        const angle = (step / 11) * Math.PI;

        return [-Math.cos(angle), Math.sin(angle)];
    }),
    true,
);

/** All of them are about 2 high, stand upright and look at the viewer. */
export const visitors: Visitor[] = [
    {
        body: wrap(
            loft(square, [
                [-0.8, 0],
                [-0.8, 0.8],
                [0.8, 0.8],
                [0.8, 0],
            ]),
        ),
        eyes: [
            { position: { x: -0.3, y: -0.2, z: 0.8 }, size: 0.26 },
            { position: { x: 0.32, y: -0.26, z: 0.8 }, size: 0.32 },
        ],
    },
    {
        body: wrap(ball, roundSides / 2),
        eyes: [{ position: { x: 0, y: -0.2, z: 0.86 }, size: 0.42 }],
    },
    {
        body: wrap(
            loft(square, [
                [-0.85, 0],
                [-0.85, 0.95],
                [1.05, 0],
            ]),
        ),
        eyes: [
            { position: { x: -0.18, y: -0.12, z: 0.5 }, size: 0.17 },
            { position: { x: 0.2, y: -0.12, z: 0.5 }, size: 0.17 },
            { position: { x: 0.01, y: -0.45, z: 0.33 }, size: 0.17 },
        ],
    },
    {
        body: wrap(
            loft(
                circle(roundSides),
                [
                    [-0.95, 0],
                    [-0.95, 0.55],
                    [-0.85, 0.62],
                    [0.85, 0.62],
                    [0.95, 0.55],
                    [0.95, 0],
                ],
                true,
            ),
            roundSides / 2,
        ),
        eyes: [
            { position: { x: -0.24, y: -0.42, z: 0.55 }, size: 0.2 },
            { position: { x: 0.24, y: -0.36, z: 0.55 }, size: 0.27 },
        ],
    },
];

/**
 * Stands a solid up and spreads the photo over it, repeated after every
 * `sidesPerPhoto` sides.
 */
function wrap(solid: Vertex[], sidesPerPhoto = 1): Vertex[] {
    return solid.map(({ position, normal, u, v }, index) => {
        // Six corners belong to one side, and its first one tells which.
        const side = Math.floor(solid[index - (index % 6)]?.v ?? 0);
        const across = ((side % sidesPerPhoto) + v - side) / sidesPerPhoto;

        return {
            position: { x: position.x, y: -position.z, z: position.y },
            normal: { x: normal.x, y: -normal.z, z: normal.y },
            u: 1 - across,
            v: 1 - u,
        };
    });
}
