import { describe, expect, it } from 'vite-plus/test';
import { shatter } from './shatter';
import type { Point } from './shatter';

function area(shard: Point[]): number {
    return Math.abs(
        shard.reduce((sum, { x, y }, index) => {
            const next = shard[(index + 1) % shard.length] ?? { x, y };

            return sum + (x * next.y - next.x * y) / 2;
        }, 0),
    );
}

describe('shatter', () => {
    it.each([
        ['landscape', 600, 400, { x: 300, y: 200 }],
        ['tall and narrow', 20, 900, { x: 12, y: 700 }],
        ['hit near a corner', 500, 500, { x: 10, y: 10 }],
    ])('covers a %s photo exactly', (_, width, height, impact) => {
        const shards = shatter(width, height, impact);
        const total = shards.reduce((sum, shard) => sum + area(shard), 0);

        expect(total).toBeCloseTo(width * height, 3);

        for (const { x, y } of shards.flat()) {
            expect(x).toBeGreaterThanOrEqual(-1e-6);
            expect(x).toBeLessThanOrEqual(width + 1e-6);
            expect(y).toBeGreaterThanOrEqual(-1e-6);
            expect(y).toBeLessThanOrEqual(height + 1e-6);
        }
    });
});
