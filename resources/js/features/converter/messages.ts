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
    options: 'Options',
    quality: 'Quality',
    qualityHint: 'Lower quality makes a smaller file with less detail.',
    reduceColors: 'Limit to 256 colors',
    reduceColorsHint:
        'Makes the file much smaller. Smooth gradients may show bands.',
    size: 'Size',
    originalSize: 'Original',
    maxWidth: 'Max width',
    maxWidthInput: 'Max width in pixels',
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
    questions: [
        {
            question: 'Where do my photos go?',
            answer: 'Nowhere. The converter is code that your browser downloads and runs, so the files never leave your device.',
        },
        {
            question: 'Which format should I pick?',
            answer: 'WebP for websites: it is usually smaller than JPG and works in every current browser. AVIF is often smaller still, but slower to save. JPG when the file has to open everywhere, but it turns transparent backgrounds white. PNG for logos and screenshots that must stay sharp.',
        },
        {
            question: 'Can I convert many images at once?',
            answer: 'Yes. Add as many as you like and download them in one ZIP file. A single image can have up to 100 megapixels.',
        },
        {
            question: 'Does it keep location and camera data?',
            answer: 'No. The new file has only the picture, so the place and date it was taken are gone. Keep the original if you need them.',
        },
        {
            question: 'How do I make a file even smaller?',
            answer: 'Open Options after you add an image. You can lower the quality, make the image smaller, or limit a PNG to 256 colors.',
        },
        {
            question: 'Why did a UFO take my photo?',
            answer: 'Progress bars are boring. Every conversion plays a random animation instead. If you turned on reduced motion in your system, they stay off.',
        },
    ],
};
