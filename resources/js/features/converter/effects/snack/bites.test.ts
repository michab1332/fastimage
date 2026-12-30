import { describe, expect, it } from 'vite-plus/test';
import { planBites } from './bites';

describe('planBites', () => {
    it.each([
        { name: 'landscape', width: 400, height: 260 },
        { name: 'panorama', width: 500, height: 40 },
        { name: 'very tall', width: 30, height: 260 },
    ])('leaves something of a $name photo', ({ width, height }) => {
        const bites = planBites({ width, height }, 60);

        expect(bites.length).toBeGreaterThan(0);
        expect(bites.length).toBeLessThanOrEqual(16);

        for (const { x, y, radius } of bites) {
            expect(x).toBeGreaterThan(0);
            expect(x).toBeLessThan(width);
            expect(y + radius).toBeLessThan(height);
        }
    });
});
