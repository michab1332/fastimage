import type { OutputFormat } from './types';

type FormatInfo = { label: string; mimeType: string; extension: string };

export const outputFormats: Record<OutputFormat, FormatInfo> = {
    webp: { label: 'WebP', mimeType: 'image/webp', extension: 'webp' },
    avif: { label: 'AVIF', mimeType: 'image/avif', extension: 'avif' },
    jpeg: { label: 'JPEG', mimeType: 'image/jpeg', extension: 'jpg' },
    png: { label: 'PNG', mimeType: 'image/png', extension: 'png' },
};
