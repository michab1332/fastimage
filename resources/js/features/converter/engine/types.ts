export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif';

export type ConversionOptions = { format: OutputFormat };

export type ConversionResult = {
    blob: Blob;
    format: OutputFormat;
    width: number;
    height: number;
};

export type ConversionErrorCode =
    | 'unreadable'
    | 'too_many_pixels'
    | 'encoding_failed';

export interface Converter {
    convert(
        file: File,
        options: ConversionOptions,
        signal: AbortSignal,
    ): Promise<ConversionResult>;
    dispose(): void;
}
