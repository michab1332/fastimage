const formatter = new Intl.NumberFormat('pl', { maximumFractionDigits: 1 });

export function formatFileSize(bytes: number): string {
    if (bytes < 1000) {
        return `${bytes} B`;
    }

    if (bytes < 1_000_000) {
        return `${formatter.format(Math.round(bytes / 1000))} KB`;
    }

    return `${formatter.format(bytes / 1_000_000)} MB`;
}
