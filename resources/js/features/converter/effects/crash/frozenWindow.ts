import type { Scene } from '../types';

const titleBar = 24;
const share = 0.58;

export type FrozenWindow = {
    image: HTMLCanvasElement;
    width: number;
    height: number;
};

/** The photo in the window of an app that stopped responding. */
export function drawFrozenWindow(
    { context: stage, width: stageWidth, photo, rect }: Scene,
    title: string,
): FrozenWindow {
    const photoWidth = rect.width * share;
    const photoHeight = rect.height * share;
    const width = Math.max(photoWidth, 120);
    const height = photoHeight + titleBar;
    const ratio = stage.canvas.width / stageWidth;
    const image = document.createElement('canvas');

    image.width = Math.ceil(width * ratio);
    image.height = Math.ceil(height * ratio);

    const context = image.getContext('2d');

    if (!context) {
        throw new Error('Canvas 2D is not available');
    }

    context.scale(ratio, ratio);
    context.fillStyle = '#f3f3f3';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(
        photo,
        (width - photoWidth) / 2,
        titleBar,
        photoWidth,
        photoHeight,
    );
    drawVeil(context, 0, titleBar, width, photoHeight);

    context.fillStyle = '#5a5a5a';
    context.font = '12px system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.save();
    context.beginPath();
    context.rect(0, 0, width - 28, titleBar);
    context.clip();
    context.fillText(title, 9, titleBar / 2 + 1);
    context.restore();

    context.strokeStyle = '#5a5a5a';
    context.beginPath();
    context.moveTo(width - 18, titleBar / 2 - 4);
    context.lineTo(width - 10, titleBar / 2 + 4);
    context.moveTo(width - 10, titleBar / 2 - 4);
    context.lineTo(width - 18, titleBar / 2 + 4);
    context.stroke();

    context.strokeStyle = '#8c8c8c';
    context.strokeRect(0.5, 0.5, width - 1, height - 1);

    return { image, width, height };
}

/** The pale layer that covers a window which no longer answers. */
export function drawVeil(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
) {
    context.fillStyle = 'rgb(255 255 255 / 0.38)';
    context.fillRect(x, y, width, height);
}

export function drawCursor(
    context: CanvasRenderingContext2D,
    x: number,
    y: number,
) {
    const outline = [
        [0, 0],
        [0, 17],
        [4, 13.5],
        [6.8, 19.5],
        [9.4, 18.3],
        [6.7, 12.5],
        [12, 12.2],
    ] as const;

    context.save();
    context.translate(x, y);
    context.scale(1.25, 1.25);
    context.beginPath();
    outline.forEach(([dx, dy]) => context.lineTo(dx, dy));
    context.closePath();
    context.fillStyle = '#fff';
    context.strokeStyle = '#000';
    context.lineWidth = 1.2;
    context.lineJoin = 'round';
    context.fill();
    context.stroke();
    context.restore();
}
