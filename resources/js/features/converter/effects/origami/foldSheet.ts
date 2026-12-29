import type { Vector } from '../vector';

/** A point of the paper and the place of the photo printed there, from 0 to 1. */
export type PaperPoint = Vector & { u: number; v: number };

/** A flat, convex piece of paper. Its corners go clockwise on the printed side. */
export type Facet = PaperPoint[];

export type Fold = {
    /** A point on the crease and the direction in which the moving part lies. */
    x: number;
    y: number;
    towards: { x: number; y: number };
    /** 1 folds the paper towards the viewer, -1 behind. */
    side: 1 | -1;
};

/** Keeps layers of folded paper from flickering through each other. */
const paperThickness = 0.6;

export function createSheet(width: number, height: number): Facet {
    const corners = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
    ] as const;

    return corners.map(([u, v]) => ({
        x: (u - 0.5) * width,
        y: (v - 0.5) * height,
        z: 0,
        u,
        v,
    }));
}

/** Folds flat paper along a line, all layers at once. `amount` goes from 0 to 1. */
export function foldPaper(
    facets: Facet[],
    { x, y, towards, side }: Fold,
    amount: number,
): Facet[] {
    const distance = (point: PaperPoint) =>
        (point.x - x) * towards.x + (point.y - y) * towards.y;
    const heights = facets.flat().map(({ z }) => z * side);
    // Turning around a line just above the top layer puts the moving part on top.
    const axis = (Math.max(...heights) + paperThickness / 2) * side;
    const cos = Math.cos(amount * Math.PI);
    const sin = Math.sin(amount * Math.PI) * side;

    const turn = (point: PaperPoint): PaperPoint => {
        const across = distance(point);
        const above = point.z - axis;
        const shift = across * cos - above * sin - across;

        return {
            ...point,
            x: point.x + towards.x * shift,
            y: point.y + towards.y * shift,
            z: axis + across * sin + above * cos,
        };
    };

    return facets.flatMap((facet) => [
        ...cut(facet, (point) => -distance(point)),
        ...cut(facet, distance).map((part) => part.map(turn)),
    ]);
}

/** Leaves the part of a facet where the distance is positive, if there is any. */
function cut(facet: Facet, distance: (point: PaperPoint) => number): Facet[] {
    const isInside = (value: number) => value > 0.001;

    if (!facet.some((point) => isInside(distance(point)))) {
        return [];
    }

    const part = facet.flatMap((point, index) => {
        const previous = facet.at(index - 1) ?? point;
        const from = distance(previous);
        const to = distance(point);
        const kept = isInside(to) ? [point] : [];

        return isInside(from) === isInside(to)
            ? kept
            : [mix(previous, point, from / (from - to)), ...kept];
    });

    return [part];
}

function mix(from: PaperPoint, to: PaperPoint, t: number): PaperPoint {
    return {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        z: from.z + (to.z - from.z) * t,
        u: from.u + (to.u - from.u) * t,
        v: from.v + (to.v - from.v) * t,
    };
}
