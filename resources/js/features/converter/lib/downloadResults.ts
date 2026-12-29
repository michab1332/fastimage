import type { ConversionResult } from '../engine/types';
import { outputFileName, uniqueFileNames } from './outputFileName';

type Download = { sourceName: string; result: ConversionResult };

function save(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = name;
    link.click();

    // Revoking right away cancels the download in Safari.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function downloadOne({ sourceName, result }: Download) {
    save(result.blob, outputFileName(sourceName, result.format));
}

export async function downloadAll(downloads: Download[]) {
    const [first, ...others] = downloads;

    if (first && others.length === 0) {
        downloadOne(first);

        return;
    }

    const { downloadZip } = await import('client-zip');
    const names = uniqueFileNames(
        downloads.map(({ sourceName, result }) =>
            outputFileName(sourceName, result.format),
        ),
    );
    const entries = downloads.map(({ result }, index) => ({
        name: names[index],
        input: result.blob,
    }));

    save(await downloadZip(entries).blob(), 'fastimage.zip');
}
