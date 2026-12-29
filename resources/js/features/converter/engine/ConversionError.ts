import type { ConversionErrorCode } from './types';

export class ConversionError extends Error {
    constructor(
        readonly code: ConversionErrorCode,
        options?: ErrorOptions,
    ) {
        super(code, options);
        this.name = 'ConversionError';
    }
}
