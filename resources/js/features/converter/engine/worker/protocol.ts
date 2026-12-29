import type {
    ConversionErrorCode,
    ConversionOptions,
    ConversionResult,
} from '../types';

export type WorkerRequest = { file: File; options: ConversionOptions };

export type WorkerResponse =
    | { status: 'done'; result: ConversionResult }
    | { status: 'failed'; code: ConversionErrorCode };
