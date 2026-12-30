import type { Vector } from '../vector';

/** A brick of the wall; everything is measured from the middle of the photo. */
export type Block = {
    x: number;
    y: number;
    width: number;
    height: number;
    /** Where the blast carries it. */
    flight: Vector;
    axis: Vector;
    angle: number;
    seed: number;
    /** A chip that is not a part of the photo. */
    isRubble: boolean;
};

const rubbleCount = 70;

const spread = (range: number) => (Math.random() * 2 - 1) * range;

/** Splits a photo into rows of bricks of different lengths. */
export function buildWall(width: number, height: number): Block[] {
    const size = Math.sqrt(width * height) / 6;
    const rows = Math.max(Math.round(height / (size * 0.82)), 2);
    const reach = Math.max(width, height);

    const bricks = Array.from({ length: rows }, (_, row) => {
        const columns = Math.max(Math.round(width / size), 1) + (row % 2);
        const lengths = Array.from(
            { length: columns },
            () => 0.7 + Math.random() * 0.6,
        );
        const total = lengths.reduce((sum, length) => sum + length);
        let left = -width / 2;

        return lengths.map((length) => {
            const blockWidth = (length / total) * width;
            const x = left + blockWidth / 2;
            const y = ((row + 0.5) / rows - 0.5) * height;

            left += blockWidth;

            return createBlock(
                { x, y, width: blockWidth, height: height / rows },
                reach,
            );
        });
    }).flat();
    const rubble = Array.from({ length: rubbleCount }, () => ({
        ...createBlock(
            {
                x: spread(width / 2),
                y: spread(height / 2),
                width: size * (0.1 + Math.random() * 0.2),
                height: size * (0.1 + Math.random() * 0.2),
            },
            reach,
        ),
        isRubble: true,
    }));

    return [...bricks, ...rubble];
}

function createBlock(
    place: Pick<Block, 'x' | 'y' | 'width' | 'height'>,
    reach: number,
): Block {
    const { x, y } = place;
    const axis = { x: spread(1), y: spread(1), z: spread(0.4) };
    const length = Math.hypot(axis.x, axis.y, axis.z) || 1;
    const depth = 0.35 + Math.random() ** 1.3 * 2.9;

    return {
        ...place,
        flight: {
            // Things look smaller far away, so they fly apart to fill the stage.
            x: x * (0.15 + depth * 0.22) + spread(0.06 + depth * 0.12) * reach,
            y: y * (0.05 + depth * 0.2) + spread(0.04 + depth * 0.08) * reach,
            z: -depth * reach,
        },
        axis: { x: axis.x / length, y: axis.y / length, z: axis.z / length },
        // After full turns the photo still shows on most of them.
        angle: (Math.random() < 0.5 ? -1 : 1) * Math.PI * 2 + spread(1.1),
        seed: Math.random() * 100,
        isRubble: false,
    };
}
