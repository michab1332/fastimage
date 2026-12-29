import type { Point } from '../glass/shatter';

export type Cut = { through: Point; angle: number };

export type Piece = {
    corners: Point[];
    center: Point;
    /** On which side of each cut it lies: -1 or 1. */
    sides: number[];
};

/** Every cut goes through the whole photo, like a real blade would. */
export function cutPhoto(width: number, height: number, cuts: Cut[]): Piece[] {
    let pieces = [
        {
            corners: [
                { x: 0, y: 0 },
                { x: width, y: 0 },
                { x: width, y: height },
                { x: 0, y: height },
            ],
            sides: [] as number[],
        },
    ];

    for (const cut of cuts) {
        pieces = pieces.flatMap(({ corners, sides }) =>
            [-1, 1].flatMap((side) => {
                const part = keepSide(corners, cut, side);

                return part.length < 3
                    ? []
                    : [{ corners: part, sides: [...sides, side] }];
            }),
        );
    }

    return pieces.map((piece) => ({
        ...piece,
        center: {
            x: average(piece.corners.map(({ x }) => x)),
            y: average(piece.corners.map(({ y }) => y)),
        },
    }));
}

const average = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;

function keepSide(corners: Point[], cut: Cut, side: number): Point[] {
    const distance = ({ x, y }: Point) =>
        side *
        ((y - cut.through.y) * Math.cos(cut.angle) -
            (x - cut.through.x) * Math.sin(cut.angle));

    return corners.flatMap((corner, index) => {
        const next = corners[(index + 1) % corners.length] ?? corner;
        const here = distance(corner);
        const there = distance(next);
        const kept = here > 0 ? [corner] : [];

        if (here > 0 !== there > 0) {
            const t = here / (here - there);

            kept.push({
                x: corner.x + (next.x - corner.x) * t,
                y: corner.y + (next.y - corner.y) * t,
            });
        }

        return kept;
    });
}
