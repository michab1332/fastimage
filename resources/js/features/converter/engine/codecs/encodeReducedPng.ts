type Pixels = Pick<ImageData, 'width' | 'height'> & {
    data: Uint8ClampedArray<ArrayBuffer>;
};

const maxColors = 256;

/** UPNG reserves too little room for the palette in tiny images and breaks them. */
const minPixels = 1024;

/** Returns null when the image is too small to gain anything. */
export async function encodeReducedPng({
    data,
    width,
    height,
}: Pixels): Promise<ArrayBuffer | null> {
    if (width * height < minPixels) {
        return null;
    }

    const { default: UPNG } = await import('upng-js');

    return UPNG.encode([data.buffer], width, height, maxColors);
}
