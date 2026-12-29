import { ConversionError } from '../ConversionError';

const maxPixels = 100_000_000;

/** The browser applies EXIF rotation and converts colours to sRGB. */
export async function decodeNative(
    file: File,
    background: string | null,
): Promise<ImageData> {
    const bitmap = await createImageBitmap(file).catch((cause: unknown) => {
        throw new ConversionError('unreadable', { cause });
    });

    try {
        const { width, height } = bitmap;

        if (width * height > maxPixels) {
            throw new ConversionError('too_many_pixels');
        }

        const context = new OffscreenCanvas(width, height).getContext('2d');

        if (!context) {
            throw new ConversionError('unreadable');
        }

        if (background) {
            context.fillStyle = background;
            context.fillRect(0, 0, width, height);
        }

        context.drawImage(bitmap, 0, 0);

        return context.getImageData(0, 0, width, height);
    } finally {
        bitmap.close();
    }
}
