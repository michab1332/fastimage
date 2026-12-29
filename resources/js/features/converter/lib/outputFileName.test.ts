import { describe, expect, it } from 'vite-plus/test';
import { outputFileName, uniqueFileNames } from './outputFileName';

describe('outputFileName', () => {
    it('replaces only the last extension', () => {
        expect(outputFileName('wakacje.2026.HEIC', 'jpeg')).toBe(
            'wakacje.2026.jpg',
        );
    });

    it('adds an extension when the input has none', () => {
        expect(outputFileName('zdjecie', 'webp')).toBe('zdjecie.webp');
    });
});

describe('uniqueFileNames', () => {
    it('numbers repeated names without reusing an existing one', () => {
        expect(
            uniqueFileNames(['a.webp', 'a (2).webp', 'a.webp', 'a.webp']),
        ).toEqual(['a.webp', 'a (2).webp', 'a (3).webp', 'a (4).webp']);
    });
});
