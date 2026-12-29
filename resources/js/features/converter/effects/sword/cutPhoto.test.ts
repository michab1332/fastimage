import { describe, expect, it } from 'vite-plus/test';
import type { Point } from '../glass/shatter';
import { cutPhoto } from './cutPhoto';

const areaOf = (corners: Point[]) =>
    Math.abs(
        corners.reduce((sum, { x, y }, index) => {
            const next = corners[(index + 1) % corners.length]!;

            return sum + x * next.y - next.x * y;
        }, 0) / 2,
    );

describe('cutPhoto', () => {
    it('splits the photo without losing any of it', () => {
        const pieces = cutPhoto(300, 200, [
            { through: { x: 150, y: 100 }, angle: -0.5 },
            { through: { x: 140, y: 90 }, angle: 1.1 },
            { through: { x: 170, y: 120 }, angle: 0.2 },
        ]);
        const area = pieces.reduce(
            (sum, { corners }) => sum + areaOf(corners),
            0,
        );

        expect(pieces.length).toBeGreaterThanOrEqual(6);
        expect(area).toBeCloseTo(300 * 200);
    });

    it('leaves the photo whole when the blade misses it', () => {
        expect(
            cutPhoto(300, 200, [{ through: { x: 0, y: 900 }, angle: 0 }]),
        ).toHaveLength(1);
    });
});
