const formatter = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

export function formatFileSize(bytes: number): string {
    if (bytes < 1000) {
        return `${bytes} B`;
    }

    if (bytes < 1_000_000) {
        return `${formatter.format(Math.round(bytes / 1000))} KB`;
    }

    return `${formatter.format(bytes / 1_000_000)} MB`;
}

const percentFormatter = new Intl.NumberFormat('en', {
    style: 'percent',
    maximumFractionDigits: 0,
    signDisplay: 'exceptZero',
});

/** Takes the new size divided by the old one, so 0.25 becomes −75%. */
export function formatSizeChange(ratio: number): string {
    return percentFormatter.format(ratio - 1);
}
