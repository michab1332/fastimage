import type {
    ConversionErrorCode,
    ConversionOptions,
    ConversionResult,
} from './engine/types';

export type ConversionState =
    | { status: 'idle' | 'processing' }
    | {
          status: 'done';
          result: ConversionResult;
          options: ConversionOptions;
      }
    | {
          status: 'failed';
          code: ConversionErrorCode;
          options: ConversionOptions;
      };

export type ConversionJob = { id: number; file: File; state: ConversionState };
