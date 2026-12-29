import UPNG from 'upng-js';
import { describe, expect, it } from 'vite-plus/test';
import { encodeReducedPng } from './encodeReducedPng';

function noise(width: number, height: number) {
    const data = new Uint8ClampedArray(width * height * 4);

    for (let index = 0; index < data.length; index++) {
        data[index] = index % 4 === 3 ? 255 : (index * index * 31) % 253;
    }

    return { data, width, height };
}

describe('encodeReducedPng', () => {
    it('writes a readable PNG with at most 256 colors', async () => {
        const png = await encodeReducedPng(noise(32, 32));

        expect(png).not.toBeNull();

        const image = UPNG.decode(png!);
        const colors = new Uint32Array(UPNG.toRGBA8(image)[0]!);

        expect([image.width, image.height]).toEqual([32, 32]);
        expect(new Set(colors).size).toBeLessThanOrEqual(256);
        expect(new Set(colors).size).toBeGreaterThan(100);
    });

    it('skips tiny images', async () => {
        expect(await encodeReducedPng(noise(16, 16))).toBeNull();
    });
});
