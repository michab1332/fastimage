type Size = { width: number; height: number };

/**
 * A part of the stage that changes a few times per second. Every copy of a large
 * canvas costs a lot, so all that moves together is put on the stage as one.
 */
export class Layer {
    private readonly canvas = document.createElement('canvas');
    private key = '';

    /** Paints again only for a new `key` or a new size of the stage. */
    draw(
        context: CanvasRenderingContext2D,
        { width, height }: Size,
        key: string,
        paint: (context: CanvasRenderingContext2D) => void,
    ) {
        const { canvas } = this;
        const ratio = Math.min(devicePixelRatio, 2);
        const wholeKey = [key, width, height, ratio].join();
        const own = canvas.getContext('2d');

        if (own && wholeKey !== this.key) {
            this.key = wholeKey;
            // A new size also clears the canvas.
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
            own.scale(ratio, ratio);
            paint(own);
        }

        context.drawImage(canvas, 0, 0, width, height);
    }
}
