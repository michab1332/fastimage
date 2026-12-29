import type { Resize } from './types';

type Size = { width: number; height: number };

/** Keeps the proportions and never enlarges the image. */
export function targetSize({ width, height }: Size, resize: Resize): Size {
    const scale = Math.min(
        1,
        resize.unit === 'percent'
            ? resize.percent / 100
            : resize.maxWidth / width,
    );

    return {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale)),
    };
}
