import type { OutputFormat } from '../types';

type Encoder = (pixels: ImageData) => Promise<ArrayBuffer>;

/** Codecs load on first use, so visitors download only the formats they pick. */
export const encoders: Record<OutputFormat, Encoder> = {
    jpeg: async (pixels) => {
        const { encode } = await import('@jsquash/jpeg');

        return encode(pixels, { quality: 80 });
    },
    png: async (pixels) => {
        const { optimise } = await import('@jsquash/oxipng');

        return optimise(pixels, { level: 0 });
    },
    webp: async (pixels) => {
        const { encode } = await import('@jsquash/webp');

        return encode(pixels, { quality: 80 });
    },
    avif: async (pixels) => {
        const { encode } = await import('@jsquash/avif');

        return encode(pixels, { quality: 60, speed: 8 });
    },
};
