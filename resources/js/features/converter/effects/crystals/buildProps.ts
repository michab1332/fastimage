import { circle, loft } from '../solids';
import type { Vertex } from '../solids';

/** What a triangle shows; the shader gets these numbers. */
export const surfaces = {
    photo: 0,
    glass: 1,
    liquid: 2,
    liquidTop: 3,
    vapor: 4,
    crystal: 5,
    steel: 6,
    wood: 7,
};

const sides = 40;

/** The flask is 1 high and stands on the origin with its neck along the z axis. */
const flaskProfile: [height: number, radius: number][] = [
    [0, 0],
    [0, 0.3],
    [0.008, 0.335],
    [0.03, 0.362],
    [0.065, 0.37],
    [0.1, 0.362],
    [0.2, 0.318],
    [0.4, 0.218],
    [0.56, 0.138],
    [0.62, 0.112],
    [0.68, 0.1],
    [0.76, 0.097],
    [0.92, 0.097],
    [0.945, 0.107],
    [0.965, 0.122],
    [0.985, 0.122],
    [1, 0.112],
];

export const neckRadius = 0.085;
export const flask = loft(circle(sides), flaskProfile, true);

/** The liquid fills the flask up to `level`, given in heights of the flask. */
export function buildLiquid(level: number): { side: Vertex[]; top: Vertex[] } {
    const inner = flaskProfile.map(([height, radius]): [number, number] => [
        0.012 + height * 0.985,
        radius * 0.93,
    ]);
    const above = inner.findIndex(([height]) => height > level);
    const next = inner[above];
    const last = inner[above - 1];

    if (!next || !last) {
        return { side: [], top: [] };
    }

    const along = (level - last[0]) / (next[0] - last[0]);
    const radius = last[1] + (next[1] - last[1]) * along;

    return {
        side: loft(
            circle(sides),
            [...inner.slice(0, above), [level, radius]],
            true,
        ),
        top: loft(circle(sides), [
            [level, radius],
            [level, 0],
        ]),
    };
}

/** A small hammer 1 long: the handle goes up the z axis and the head strikes along x. */
export function buildMallet(): { steel: Vertex[]; wood: Vertex[] } {
    const lie = (vertex: Vertex): Vertex => ({
        ...vertex,
        position: {
            x: vertex.position.z,
            y: vertex.position.x,
            z: vertex.position.y + 0.92,
        },
        normal: {
            x: vertex.normal.z,
            y: vertex.normal.x,
            z: vertex.normal.y,
        },
    });

    return {
        steel: loft(
            circle(24),
            [
                [-0.2, 0],
                [-0.2, 0.066],
                [-0.18, 0.076],
                [-0.13, 0.076],
                [-0.11, 0.058],
                [0.1, 0.058],
                [0.12, 0.076],
                [0.18, 0.076],
                [0.2, 0.066],
                [0.2, 0],
            ],
            true,
        ).map(lie),
        wood: loft(
            circle(16),
            [
                [0, 0],
                [0, 0.03],
                [0.02, 0.04],
                [0.3, 0.042],
                [0.55, 0.03],
                [0.93, 0.027],
                [0.93, 0],
            ],
            true,
        ),
    };
}
