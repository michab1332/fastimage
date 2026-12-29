import { decodeNative } from '../codecs/decodeNative';
import { encoders } from '../codecs/encoders';
import { ConversionError } from '../ConversionError';
import { outputFormats } from '../formats';
import type { ConversionOptions, ConversionResult } from '../types';

export async function runPipeline(
    file: File,
    { format }: ConversionOptions,
): Promise<ConversionResult> {
    // JPEG has no transparency; without a background those pixels turn black.
    const background = format === 'jpeg' ? '#ffffff' : null;
    const pixels = await decodeNative(file, background);
    const { width, height } = pixels;

    const bytes = await encoders[format](pixels).catch((cause: unknown) => {
        throw new ConversionError('encoding_failed', { cause });
    });

    return {
        blob: new Blob([bytes], { type: outputFormats[format].mimeType }),
        format,
        width,
        height,
    };
}
