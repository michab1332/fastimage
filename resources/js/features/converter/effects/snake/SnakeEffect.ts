import { drawBar } from '../bar';
import { between, clamp, ease } from '../easing';
import type { ConversionEffect, Rect, Scene } from '../types';
import { planRoute } from './planRoute';
import type { Cell } from './planRoute';

type Point = { x: number; y: number };

const lcdColor = '#bdd468';
const lcdGridColor = 'rgb(31 42 18 / 0.07)';
const inkColor = '#1f2a12';
/** Every so many cells there is something to eat while waiting. */
const snackInterval = 9;

/**
 * A snake eats the photo cell by cell, and an old phone screen shows below. It
 * goes round until the result is ready, then leaves the new photo behind it.
 */
export class SnakeEffect implements ConversionEffect {
    readonly durations = { destroy: 3.2, hold: 0.8, rebuild: 3 };

    private grid = { columns: 2, rows: 2 };
    private route: Cell[] = [];
    /** How many cells the head has passed since the beginning. */
    private head = 0;
    /** Where the head was when the result came. */
    private turningPoint: number | null = null;

    start({ rect }: Scene) {
        const size = Math.max(Math.sqrt((rect.width * rect.height) / 72), 14);

        this.grid = {
            columns: Math.max(Math.round(rect.width / size), 2),
            rows: Math.max(Math.round(rect.height / size / 2), 1) * 2,
        };
        this.route = planRoute(this.grid.columns, this.grid.rows);
    }

    update({ phase, progress }: Scene, seconds: number) {
        const cells = this.route.length;

        switch (phase) {
            case 'destroy':
                this.head = cells * settle(progress);
                break;
            case 'hold':
                // The speed at which eating ends.
                this.head += (seconds * cells) / 2 / this.durations.destroy;
                break;
            case 'rebuild':
                this.turningPoint ??= this.head;
                this.head =
                    this.turningPoint +
                    (this.end - this.turningPoint) * settle(progress);
                break;
        }
    }

    draw(scene: Scene) {
        const { context, rect, photo, result, phase, progress } = scene;
        const picture = phase === 'rebuild' ? (result ?? photo) : photo;
        const lcdOpacity =
            phase === 'destroy'
                ? between(progress, 0, 0.06)
                : phase === 'rebuild'
                  ? 1 - between(progress, 0.92, 1)
                  : 1;

        drawBar(context, rect);
        this.drawScreen(context, rect, lcdOpacity);
        this.drawPhoto(context, rect, picture, phase === 'rebuild');

        if (phase === 'hold') {
            this.drawSnack(context, rect);
        }

        this.drawSnake(context, rect, picture);
        drawFrame(context, rect, lcdOpacity);
    }

    dispose() {}

    /** Where the head stops: a full round, and a little more for the last cells. */
    private get end(): number {
        return Math.round(this.turningPoint ?? 0) + this.route.length + 2;
    }

    private get length(): number {
        const longest = clamp(this.route.length / 75) * 12;

        if (this.turningPoint === null) {
            return Math.min(2 + this.head * 0.2, longest);
        }

        return Math.min(longest, Math.max(this.end - this.head - 2, 0) * 0.6);
    }

    private isEaten(index: number): boolean {
        return this.head > index - 0.2;
    }

    /** How far the new cell has grown in, from 0 to 1. */
    private laidAmount(index: number): number {
        const first = Math.round(this.turningPoint ?? 0);
        const cells = this.route.length;
        const order = (((index - first) % cells) + cells) % cells;

        return clamp((this.head - this.length - first - order - 0.5) / 1.5);
    }

    private cellRect({ column, row }: Cell, rect: Rect): Rect {
        const { columns, rows } = this.grid;
        // Whole pixels, or thin lines would show between the cells.
        const left = Math.round(rect.x + (column / columns) * rect.width);
        const top = Math.round(rect.y + (row / rows) * rect.height);

        return {
            x: left,
            y: top,
            width:
                Math.round(rect.x + ((column + 1) / columns) * rect.width) -
                left,
            height: Math.round(rect.y + ((row + 1) / rows) * rect.height) - top,
        };
    }

    private drawScreen(
        context: CanvasRenderingContext2D,
        rect: Rect,
        opacity: number,
    ) {
        context.save();
        context.globalAlpha = opacity;

        for (const [index, cell] of this.route.entries()) {
            if (this.turningPoint === null && !this.isEaten(index)) {
                continue;
            }

            const { x, y, width, height } = this.cellRect(cell, rect);

            if (this.turningPoint !== null && this.laidAmount(index) === 1) {
                continue;
            }

            context.fillStyle = lcdColor;
            context.fillRect(x, y, width, height);
            context.fillStyle = lcdGridColor;
            context.fillRect(x + 1, y + 1, width - 2, height - 2);
        }

        context.restore();
    }

    private drawPhoto(
        context: CanvasRenderingContext2D,
        rect: Rect,
        picture: ImageBitmap,
        isNew: boolean,
    ) {
        context.save();
        context.beginPath();

        for (const [index, cell] of this.route.entries()) {
            const amount = isNew
                ? this.laidAmount(index)
                : Number(!this.isEaten(index));

            if (amount === 0) {
                continue;
            }

            const { x, y, width, height } = this.cellRect(cell, rect);
            const inset = (1 - amount) * 0.25;

            context.rect(
                x + width * inset,
                y + height * inset,
                width * (1 - inset * 2),
                height * (1 - inset * 2),
            );
        }

        context.clip();
        context.drawImage(picture, rect.x, rect.y, rect.width, rect.height);
        context.restore();
    }

    private drawSnack(context: CanvasRenderingContext2D, rect: Rect) {
        const place = this.pointAt(
            Math.ceil((this.head + 0.4) / snackInterval) * snackInterval,
            rect,
        );
        const pixel = this.thickness(rect) / 5;

        context.fillStyle = inkColor;

        for (const [x, y] of [
            [0, -1],
            [-1, 0],
            [1, 0],
            [0, 1],
        ] as const) {
            context.fillRect(
                place.x + (x - 0.5) * pixel,
                place.y + (y - 0.5) * pixel,
                pixel,
                pixel,
            );
        }
    }

    private drawSnake(
        context: CanvasRenderingContext2D,
        rect: Rect,
        picture: ImageBitmap,
    ) {
        const { head, length } = this;
        const isLeaving = this.turningPoint !== null;
        const size =
            this.thickness(rect) *
            (isLeaving ? clamp((this.end - head) / 2) : clamp(head * 2));
        const tail = Math.max(head - length, isLeaving ? -Infinity : 0);

        if (size === 0) {
            return;
        }

        context.save();
        context.strokeStyle = inkColor;
        context.lineWidth = size;
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.beginPath();

        const start = this.pointAt(tail, rect);

        context.moveTo(start.x, start.y);

        for (let index = Math.ceil(tail); index < head; index++) {
            const point = this.pointAt(index, rect);

            context.lineTo(point.x, point.y);
        }

        const end = this.pointAt(head, rect);

        context.lineTo(end.x, end.y);
        context.stroke();

        // What it has eaten shows on its back.
        for (let distance = 1; distance <= head - tail; distance++) {
            const place = this.pointAt(head - distance, rect);
            const eaten = this.route[this.wrap(Math.round(head - distance))];

            if (eaten) {
                this.drawBite(context, picture, eaten, place, size * 0.68);
            }
        }

        const next = this.pointAt(head + 0.05, rect);

        drawHead(
            context,
            end,
            Math.atan2(next.y - end.y, next.x - end.x),
            size,
        );
        context.restore();
    }

    private drawBite(
        context: CanvasRenderingContext2D,
        picture: ImageBitmap,
        { column, row }: Cell,
        { x, y }: Point,
        size: number,
    ) {
        const width = picture.width / this.grid.columns;
        const height = picture.height / this.grid.rows;

        context.drawImage(
            picture,
            column * width,
            row * height,
            width,
            height,
            x - size / 2,
            y - size / 2,
            size,
            size,
        );
    }

    private thickness({ width, height }: Rect): number {
        return (
            Math.min(width / this.grid.columns, height / this.grid.rows) * 0.84
        );
    }

    private wrap(index: number): number {
        const cells = this.route.length;

        return ((index % cells) + cells) % cells;
    }

    /** A place on the route, also between two cells. */
    private pointAt(distance: number, rect: Rect): Point {
        const index = Math.floor(distance);
        const from = this.route[this.wrap(index)];
        const to = this.route[this.wrap(index + 1)];

        if (!from || !to) {
            return { x: rect.x, y: rect.y };
        }

        const t = distance - index;
        const { columns, rows } = this.grid;

        return {
            x:
                rect.x +
                ((from.column + (to.column - from.column) * t + 0.5) /
                    columns) *
                    rect.width,
            y:
                rect.y +
                ((from.row + (to.row - from.row) * t + 0.5) / rows) *
                    rect.height,
        };
    }
}

/** Starts and ends at half the average speed. */
const settle = (t: number) => (t + ease(t)) / 2;

function drawHead(
    context: CanvasRenderingContext2D,
    { x, y }: Point,
    angle: number,
    size: number,
) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);

    context.fillStyle = '#d8442f';
    context.fillRect(size * 0.5, -size * 0.05, size * 0.38, size * 0.1);

    context.fillStyle = inkColor;
    context.beginPath();
    context.roundRect(
        -size * 0.55,
        -size * 0.6,
        size * 1.2,
        size * 1.2,
        size * 0.3,
    );
    context.fill();

    for (const side of [-1, 1]) {
        context.fillStyle = '#f4f7df';
        context.beginPath();
        context.arc(
            size * 0.2,
            side * size * 0.28,
            size * 0.17,
            0,
            Math.PI * 2,
        );
        context.fill();
        context.fillStyle = inkColor;
        context.beginPath();
        context.arc(
            size * 0.26,
            side * size * 0.28,
            size * 0.08,
            0,
            Math.PI * 2,
        );
        context.fill();
    }

    context.restore();
}

function drawFrame(
    context: CanvasRenderingContext2D,
    { x, y, width, height }: Rect,
    opacity: number,
) {
    context.save();
    context.globalAlpha = opacity;
    context.strokeStyle = inkColor;
    context.lineWidth = 5;
    context.strokeRect(x - 2, y - 2, width + 4, height + 4);
    context.restore();
}
