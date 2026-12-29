import type {
    ConversionErrorCode,
    ConversionResult,
    OutputFormat,
} from './engine/types';

export type ConversionState =
    | { status: 'idle' | 'processing' }
    | { status: 'done'; result: ConversionResult }
    | { status: 'failed'; code: ConversionErrorCode; format: OutputFormat };

export type ConversionJob = { id: number; file: File; state: ConversionState };
