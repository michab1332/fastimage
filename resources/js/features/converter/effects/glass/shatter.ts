export type Point = { x: number; y: number };

/**
 * Splits a rectangle into convex shards the way glass breaks: cracks run out
 * from the impact, and shorter ones join them, so shards grow with distance.
 */
export function shatter(
    width: number,
    height: number,
    impact: Point,
): Point[][] {
    const rayCount = 15 + Math.floor(Math.random() * 4);
    const reach = Math.max(
        ...[0, width].flatMap((x) =>
            [0, height].map((y) => Math.hypot(x - impact.x, y - impact.y)),
        ),
    );
    // The last ring lies outside the photo even where a ray is pulled in.
    const rings = [0, 0.06, 0.14, 0.26, 0.42, 0.64, 1.6];

    const rays = Array.from({ length: rayCount }, (_, index) => {
        const angle =
            ((index + (Math.random() - 0.5) * 0.7) / rayCount) * Math.PI * 2;

        return rings.map((ring): Point => {
            const radius = ring * reach * (0.84 + Math.random() * 0.32);

            return {
                x: impact.x + Math.cos(angle) * radius,
                y: impact.y + Math.sin(angle) * radius,
            };
        });
    });

    const shards: Point[][] = [];

    for (const [index, ray] of rays.entries()) {
        const nextRay = rays[(index + 1) % rayCount] ?? ray;

        for (let ring = 1; ring < rings.length; ring++) {
            const [a, b, c, d] = [
                ray[ring - 1],
                ray[ring],
                nextRay[ring],
                nextRay[ring - 1],
            ];

            if (!a || !b || !c || !d) {
                continue;
            }

            if (ring === 1) {
                shards.push([a, b, c]);
            } else if (Math.random() < 0.6) {
                shards.push([a, b, c], [a, c, d]);
            } else {
                shards.push([a, b, c, d]);
            }
        }
    }

    return shards
        .map((shard) => clipToRect(shard, width, height))
        .filter((shard) => shard.length >= 3);
}

/** Cuts a convex polygon with one side of the rectangle after another. */
function clipToRect(shard: Point[], width: number, height: number): Point[] {
    const distances: ((point: Point) => number)[] = [
        ({ x }) => x,
        ({ x }) => width - x,
        ({ y }) => y,
        ({ y }) => height - y,
    ];

    return distances.reduce(clipToSide, shard);
}

function clipToSide(
    shard: Point[],
    distanceInside: (point: Point) => number,
): Point[] {
    return shard.flatMap((point, index) => {
        const previous = shard.at(index - 1) ?? point;
        const from = distanceInside(previous);
        const to = distanceInside(point);
        const kept = to >= 0 ? [point] : [];

        if (from >= 0 === to >= 0) {
            return kept;
        }

        const t = from / (from - to);
        const crossing = {
            x: previous.x + (point.x - previous.x) * t,
            y: previous.y + (point.y - previous.y) * t,
        };

        return [crossing, ...kept];
    });
}

export function middleOf(corners: Point[]): Point {
    return {
        x: corners.reduce((sum, { x }) => sum + x, 0) / corners.length,
        y: corners.reduce((sum, { y }) => sum + y, 0) / corners.length,
    };
}

export function distanceToLine(point: Point, from: Point, to: Point): number {
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;

    return (
        Math.abs(
            (to.x - from.x) * (point.y - from.y) -
                (to.y - from.y) * (point.x - from.x),
        ) / length
    );
}
