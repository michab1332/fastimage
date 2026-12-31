import { fullscreenVertex } from '../fullscreen';
import { PhotoProgram } from '../PhotoProgram';
import march from './march.glsl?raw';
import tools from './tools.glsl?raw';

type Place = {
    /** The ground under the figure. */
    x: number;
    y: number;
    /** Height of the figure in CSS pixels. */
    size: number;
    angle?: number;
    isFacingRight?: boolean;
    /** Above 1 for a tall and thin figure. */
    stretch?: number;
};

/** The canvas shows a square of 2 by 2 heights, with the ground at 0.22 of it. */
const spread = 2;
const ground = 0.22;
/** Large figures are drawn smaller and stretched, which their smooth shapes bear. */
const largestSide = 780;

/** Puts a drawn figure on the stage. */
export function placeFigure(
    context: CanvasRenderingContext2D,
    figure: HTMLCanvasElement | ImageBitmap,
    { x, y, size, angle = 0, isFacingRight = false, stretch = 1 }: Place,
) {
    const side = size * spread;

    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale((isFacingRight ? -1 : 1) / Math.sqrt(stretch), stretch);
    context.drawImage(figure, -side / 2, -side * (1 - ground), side, side);
    context.restore();
}

/**
 * Draws a 3D cartoon figure. Its shader has to define `INK`, `scene`, `paint`,
 * `isFlat` and `isShiny`. Lengths in it are in heights of the figure.
 *
 * Keeps the last drawing, because figures move in fewer frames than the rest.
 */
export class FigurePainter<Drawing extends object> {
    private readonly program: PhotoProgram;
    private last: Drawing | null = null;
    private lastSize = 0;

    constructor(
        figure: string,
        private readonly setFigure: (
            program: PhotoProgram,
            drawing: Drawing,
        ) => void,
    ) {
        this.program = new PhotoProgram({
            vertex: fullscreenVertex,
            fragment: [tools, figure, march].join('\n'),
        });
    }

    draw(context: CanvasRenderingContext2D, drawing: Drawing, place: Place) {
        if (drawing !== this.last || place.size !== this.lastSize) {
            this.render(drawing, place.size);
        }

        placeFigure(context, this.program.canvas, place);
    }

    /** A copy of a drawing, for figures that are on the stage many times. */
    picture(drawing: Drawing, size: number): ImageBitmap {
        this.render(drawing, size);

        const { canvas } = this.program;
        const copy = new OffscreenCanvas(canvas.width, canvas.height);

        copy.getContext('2d')?.drawImage(canvas, 0, 0);

        return copy.transferToImageBitmap();
    }

    dispose() {
        this.program.dispose();
    }

    private render(drawing: Drawing, size: number) {
        const { program } = this;
        const pixels = Math.min(size * spread, largestSide);

        program.setUniform('uPixelRatio', program.prepare(pixels, pixels));
        program.setUniform('uStage', pixels, pixels);
        this.setFigure(program, drawing);
        program.gl.drawArrays(program.gl.TRIANGLES, 0, 3);
        this.last = drawing;
        this.lastSize = size;
    }
}
