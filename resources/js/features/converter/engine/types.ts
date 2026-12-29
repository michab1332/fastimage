export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif';

export type LossyFormat = Exclude<OutputFormat, 'png'>;

export type OutputOptions =
    | { format: 'png'; reduceColors: boolean }
    | { format: LossyFormat; quality: number };

export type Resize =
    | { unit: 'percent'; percent: number }
    | { unit: 'pixels'; maxWidth: number };

export type ConversionOptions = {
    output: OutputOptions;
    resize: Resize | null;
};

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
