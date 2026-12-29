import { outputFormats } from '../engine/formats';
import type { OutputFormat } from '../engine/types';

export function outputFileName(inputName: string, format: OutputFormat) {
    const baseName = inputName.replace(/\.[^.]+$/, '');

    return `${baseName}.${outputFormats[format].extension}`;
}

/** Two inputs such as logo.png and logo.jpg would otherwise collide in a ZIP. */
export function uniqueFileNames(names: string[]): string[] {
    const used = new Set<string>();

    return names.map((name) => {
        const [, base = name, extension = ''] =
            /^(.*?)(\.[^.]+)?$/.exec(name) ?? [];
        let candidate = name;

        for (let copy = 2; used.has(candidate); copy++) {
            candidate = `${base} (${copy})${extension}`;
        }

        used.add(candidate);

        return candidate;
    });
}
