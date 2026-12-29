import { describe, expect, it } from 'vite-plus/test';
import { targetSize } from './targetSize';

const photo = { width: 4000, height: 3000 };

describe('targetSize', () => {
    it('scales by percent', () => {
        expect(targetSize(photo, { unit: 'percent', percent: 25 })).toEqual({
            width: 1000,
            height: 750,
        });
    });

    it('fits the width and keeps the proportions', () => {
        expect(targetSize(photo, { unit: 'pixels', maxWidth: 1920 })).toEqual({
            width: 1920,
            height: 1440,
        });
    });

    it('never enlarges', () => {
        expect(targetSize(photo, { unit: 'pixels', maxWidth: 5000 })).toEqual(
            photo,
        );
    });

    it('leaves at least one pixel', () => {
        expect(
            targetSize(
                { width: 3000, height: 1 },
                { unit: 'percent', percent: 25 },
            ),
        ).toEqual({ width: 750, height: 1 });
    });
});
