const width = 144;

let queue: Promise<unknown> = Promise.resolve();

/**
 * Decodes one photo at a time; a dozen 12 MP photos at once can exhaust memory.
 * Resolves to null when the browser cannot read the file.
 */
export function loadThumbnail(
    file: File,
    isCancelled: () => boolean,
): Promise<ImageBitmap | null> {
    const thumbnail = queue.then(() =>
        isCancelled()
            ? null
            : createImageBitmap(file, {
                  resizeWidth: width,
                  resizeQuality: 'medium',
              }).catch(() => null),
    );

    queue = thumbnail;

    return thumbnail;
}
