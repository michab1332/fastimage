const mimeTypeByExtension: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
    heic: 'image/heic',
    heif: 'image/heif',
};

const mimeTypes = new Set(Object.values(mimeTypeByExtension));

/**
 * Every type is listed because Safari converts files that match only a
 * wildcard: https://bugs.webkit.org/show_bug.cgi?id=303803
 */
export const acceptAttribute = [...mimeTypes].join(',');

export function isAcceptedFile(file: File): boolean {
    // Browsers without HEIC support report an empty type for those files.
    if (file.type === '') {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

        return extension in mimeTypeByExtension;
    }

    return mimeTypes.has(file.type);
}
