import { describe, expect, it } from 'vite-plus/test';
import { isAcceptedFile } from './acceptedFiles';

describe('isAcceptedFile', () => {
    it.each([
        ['photo.jpg', 'image/jpeg', true],
        ['photo.AVIF', '', true],
        ['photo.heic', 'image/heic', false],
        ['photo.heic', '', false],
        ['document.pdf', 'application/pdf', false],
    ])('checks %s with type "%s"', (name, type, expected) => {
        expect(isAcceptedFile(new File([], name, { type }))).toBe(expected);
    });
});
