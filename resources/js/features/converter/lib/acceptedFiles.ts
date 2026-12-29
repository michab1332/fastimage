const mimeTypeByExtension: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
};

const mimeTypes = new Set(Object.values(mimeTypeByExtension));

/**
 * Every type is listed because Safari converts files that match only a
 * wildcard: https://bugs.webkit.org/show_bug.cgi?id=303803
 */
export const acceptAttribute = [...mimeTypes].join(',');

export function isAcceptedFile(file: File): boolean {
    // Some systems do not know the type of newer formats and leave it empty.
    if (file.type === '') {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';

        return extension in mimeTypeByExtension;
    }

    return mimeTypes.has(file.type);
}
