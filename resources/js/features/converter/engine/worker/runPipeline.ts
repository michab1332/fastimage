import { decodeNative } from '../codecs/decodeNative';
import { encodeImage } from '../codecs/encodeImage';
import { ConversionError } from '../ConversionError';
import { outputFormats } from '../formats';
import { resizeImage } from '../resizeImage';
import type { ConversionOptions, ConversionResult } from '../types';

export async function runPipeline(
    file: File,
    { output, resize }: ConversionOptions,
): Promise<ConversionResult> {
    const { format } = output;
    // JPEG has no transparency; without a background those pixels turn black.
    const background = format === 'jpeg' ? '#ffffff' : null;
    const original = await decodeNative(file, background);

    try {
        const pixels = resize ? await resizeImage(original, resize) : original;
        const bytes = await encodeImage(pixels, output);

        return {
            blob: new Blob([bytes], { type: outputFormats[format].mimeType }),
            format,
            width: pixels.width,
            height: pixels.height,
        };
    } catch (cause) {
        throw new ConversionError('encoding_failed', { cause });
    }
}
