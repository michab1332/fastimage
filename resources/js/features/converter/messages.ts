import type { ConversionErrorCode } from './engine/types';

const plural = (count: number, word: string) =>
    `${count} ${word}${count === 1 ? '' : 's'}`;

export const messages = {
    titleLines: ['Convert your images.', 'No uploads.'],
    description:
        'Everything runs in your browser, so your photos stay on your device.',
    choose: 'Choose images',
    addMore: 'Add more',
    clear: 'Clear list',
    dropHint: 'You can also drop them on the page or paste from the clipboard.',
    dropActive: 'Drop here',
    formats: 'JPEG, PNG, WebP and AVIF',
    chooseFormat: 'Convert to',
    convert: (format: string) => `Convert to ${format}`,
    stop: 'Stop',
    bang: 'BAM!',
    crash: {
        windowTitle: 'Not responding',
        description:
            "Your photo ran into a problem and needs to change its format. We're collecting some pixels, and then we'll restart it for you.",
        progress: (percent: number) => `${percent}% complete`,
        code: 'Stop code: TOO_MANY_MEGABYTES',
    },
    wanted: {
        title: 'WANTED',
        condition: 'ALIVE OR COMPRESSED',
        reward: 'REWARD',
        amount: '1,000,000 PIXELS',
        caught: 'CAUGHT',
    },
    processing: 'Converting…',
    download: (name: string) => `Download ${name}`,
    downloadAll: (count: number) =>
        count === 1 ? 'Download image' : 'Download all (ZIP)',
    compare: 'Before and after',
    compareFile: (name: string) => `Compare before and after: ${name}`,
    compareSlider: 'Drag to compare the images',
    before: 'Before',
    errors: {
        unreadable:
            "This file won't open. It is damaged, or your browser can't read it.",
        too_many_pixels:
            'This image is too large. The limit is 100 megapixels.',
        encoding_failed: 'Saving failed. Try another format.',
    } satisfies Record<ConversionErrorCode, string>,
    fileCount: (count: number) => plural(count, 'image'),
    rejected: (count: number) =>
        `Skipped ${plural(count, 'file')}. We support JPEG, PNG, WebP and AVIF.`,
    remove: (name: string) => `Remove ${name}`,
};
