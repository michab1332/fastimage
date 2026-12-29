import { messages } from '../../messages';
import { random } from '../easing';
import type { Rect } from '../types';

export type Layout = {
    /** The whole poster on the stage. */
    paper: Rect;
    /** Where the picture is on the stage. */
    picture: Rect;
};

const ink = '#3b2614';
const slab = "Rockwell, 'Roboto Slab', Georgia, serif";
const pixelRatio = 2;

/** Fits a poster into the stage and the photo into the poster. */
export function layOutPoster(
    stage: { width: number; height: number },
    photo: Rect,
): Layout {
    const height = Math.min(stage.height - 44, (stage.width - 60) * 1.42);
    const width = height / 1.42;
    const paper = {
        x: (stage.width - width) / 2,
        y: (stage.height - height) / 2,
        width,
        height,
    };
    const slot = {
        y: paper.y + width * 0.3,
        width: width * 0.78,
        height: height - width * 0.62,
    };
    const scale = Math.min(
        slot.width / photo.width,
        slot.height / photo.height,
    );
    const picture = {
        width: photo.width * scale,
        height: photo.height * scale,
    };

    return {
        paper,
        picture: {
            ...picture,
            x: (stage.width - picture.width) / 2,
            y: slot.y + (slot.height - picture.height) / 2,
        },
    };
}

/** Prints a poster. Without a picture its place stays empty. */
export function printPoster(
    { paper, picture }: Layout,
    image?: HTMLCanvasElement,
): HTMLCanvasElement {
    const { width, height } = paper;

    return paint(width, height, (context) => {
        tearEdges(context, width, height);
        context.clip();
        paintPaper(context, width, height);

        context.strokeStyle = ink;
        context.lineWidth = width * 0.009;
        context.strokeRect(
            width * 0.045,
            width * 0.045,
            width * 0.91,
            height - width * 0.09,
        );
        context.lineWidth = width * 0.003;
        context.strokeRect(
            width * 0.06,
            width * 0.06,
            width * 0.88,
            height - width * 0.12,
        );

        const { title, condition, reward, amount } = messages.wanted;
        const write = (text: string, y: number, size: number) => {
            context.font = `900 ${width * size}px ${slab}`;
            context.fillText(text, width / 2, y, width * 0.8);
        };

        context.fillStyle = ink;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        write(title, width * 0.15, 0.128);
        write(condition, width * 0.245, 0.05);
        write(reward, height - width * 0.245, 0.062);
        write(amount, height - width * 0.14, 0.088);

        const x = picture.x - paper.x;
        const y = picture.y - paper.y;

        context.fillStyle = '#d3b67f';
        context.fillRect(x, y, picture.width, picture.height);

        if (image) {
            context.drawImage(image, x, y, picture.width, picture.height);
        }

        context.lineWidth = width * 0.008;
        context.strokeRect(x, y, picture.width, picture.height);
    });
}

/** The photo as it would look in an old newspaper. */
export function createSepia(
    photo: ImageBitmap,
    { picture }: Layout,
): HTMLCanvasElement {
    const { width, height } = picture;

    return paint(width, height, (context) => {
        context.fillStyle = '#d3b67f';
        context.fillRect(0, 0, width, height);
        context.drawImage(photo, 0, 0, width, height);
        context.globalCompositeOperation = 'color';
        context.fillStyle = '#a5793f';
        context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'multiply';
        context.fillStyle = '#f0dcb0';
        context.fillRect(0, 0, width, height);
    });
}

/** Somebody nobody has seen yet. */
export function createSilhouette({ picture }: Layout): HTMLCanvasElement {
    const { width, height } = picture;
    const unit = Math.min(width, height);

    return paint(width, height, (context) => {
        context.translate(width / 2, height / 2);
        context.fillStyle = '#5a3d20';
        context.beginPath();
        context.ellipse(0, -unit * 0.1, unit * 0.19, unit * 0.23, 0, 0, 7);
        context.fill();
        context.beginPath();
        context.ellipse(0, unit * 0.5, unit * 0.4, unit * 0.29, 0, 0, 7);
        context.fill();

        // A hat, as every outlaw has one.
        context.beginPath();
        context.ellipse(0, -unit * 0.22, unit * 0.37, unit * 0.055, 0, 0, 7);
        context.fill();
        context.beginPath();
        context.roundRect(
            -unit * 0.19,
            -unit * 0.43,
            unit * 0.38,
            unit * 0.22,
            unit * 0.07,
        );
        context.fill();

        context.fillStyle = '#e9d2a0';
        context.font = `900 ${unit * 0.3}px ${slab}`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('?', 0, -unit * 0.03);
    });
}

function paint(
    width: number,
    height: number,
    draw: (context: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
    const canvas = document.createElement('canvas');

    canvas.width = Math.ceil(width * pixelRatio);
    canvas.height = Math.ceil(height * pixelRatio);

    const context = canvas.getContext('2d');

    if (context) {
        context.scale(canvas.width / width, canvas.height / height);
        context.imageSmoothingQuality = 'high';
        draw(context);
    }

    return canvas;
}

function tearEdges(
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
) {
    const steps = 26;
    const corners = [
        [0, 0],
        [width, 0],
        [width, height],
        [0, height],
    ] as const;

    context.beginPath();

    for (const [side, [x, y]] of corners.entries()) {
        const [nextX, nextY] = corners[(side + 1) % 4] ?? [0, 0];

        for (let step = 0; step < steps; step++) {
            const t = step / steps;
            const tear = random(side * steps + step + 1) ** 3 * width * 0.02;

            // Every side is torn towards the middle of the paper.
            context.lineTo(
                x +
                    (nextX - x) * t +
                    (side === 1 ? -tear : side === 3 ? tear : 0),
                y +
                    (nextY - y) * t +
                    (side === 0 ? tear : side === 2 ? -tear : 0),
            );
        }
    }

    context.closePath();
}

function paintPaper(
    context: CanvasRenderingContext2D,
    width: number,
    height: number,
) {
    const color = context.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.3,
        width / 2,
        height / 2,
        height * 0.66,
    );

    color.addColorStop(0, '#f1ddb0');
    color.addColorStop(0.7, '#e2c68f');
    color.addColorStop(1, '#b98f55');
    context.fillStyle = color;
    context.fillRect(0, 0, width, height);

    for (let speck = 1; speck < 160; speck++) {
        context.fillStyle = `rgb(94 62 28 / ${random(speck + 0.3) * 0.16})`;
        context.beginPath();
        context.arc(
            random(speck) * width,
            random(speck + 0.7) * height,
            random(speck + 0.5) ** 3 * width * 0.02,
            0,
            Math.PI * 2,
        );
        context.fill();
    }
}
