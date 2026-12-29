import type { LossyFormat, OutputOptions } from '../types';
import { encodeReducedPng } from './encodeReducedPng';

type Encoder = (pixels: ImageData, quality: number) => Promise<ArrayBuffer>;

/** Codecs load on first use, so visitors download only the formats they pick. */
const lossyEncoders: Record<LossyFormat, Encoder> = {
    jpeg: async (pixels, quality) => {
        const { encode } = await import('@jsquash/jpeg');

        return encode(pixels, { quality });
    },
    webp: async (pixels, quality) => {
        const { encode } = await import('@jsquash/webp');

        return encode(pixels, { quality });
    },
    avif: async (pixels, quality) => {
        const { encode } = await import('@jsquash/avif');

        return encode(pixels, { quality, speed: 8 });
    },
};

async function encodePng(pixels: ImageData, reduceColors: boolean) {
    const reduced = reduceColors ? await encodeReducedPng(pixels) : null;
    const { optimise } = await import('@jsquash/oxipng');

    return optimise(reduced ?? pixels, { level: 0 });
}

export function encodeImage(
    pixels: ImageData,
    output: OutputOptions,
): Promise<ArrayBuffer> {
    return output.format === 'png'
        ? encodePng(pixels, output.reduceColors)
        : lossyEncoders[output.format](pixels, output.quality);
}
