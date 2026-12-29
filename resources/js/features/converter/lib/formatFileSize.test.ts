import { describe, expect, it } from 'vite-plus/test';
import { formatFileSize, formatSizeChange } from './formatFileSize';

describe('formatFileSize', () => {
    it.each([
        [900, '900 B'],
        [48_200, '48 KB'],
        [5_230_000, '5.2 MB'],
    ])('formats %i bytes', (bytes, expected) => {
        expect(formatFileSize(bytes)).toBe(expected);
    });
});

describe('formatSizeChange', () => {
    it('shows the direction of the change', () => {
        expect(formatSizeChange(0.25)).toMatch(/^[-−]75%$/);
        expect(formatSizeChange(1.12)).toBe('+12%');
        expect(formatSizeChange(1)).toBe('0%');
    });
});
