import { targetSize } from './targetSize';
import type { Resize } from './types';

export async function resizeImage(
    pixels: ImageData,
    options: Resize,
): Promise<ImageData> {
    const size = targetSize(pixels, options);

    if (size.width === pixels.width && size.height === pixels.height) {
        return pixels;
    }

    const { default: resize } = await import('@jsquash/resize');

    return resize(pixels, {
        ...size,
        method: 'lanczos3',
        fitMethod: 'stretch',
        premultiply: true,
        linearRGB: true,
    });
}
