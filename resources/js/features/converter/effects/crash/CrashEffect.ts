import { messages } from '../../messages';
import { drawBar } from '../bar';
import type { ConversionEffect, Rect, Scene } from '../types';
import { drawBlueScreen, drawRestart } from './blueScreen';
import { drawCursor, drawFrozenWindow, drawVeil } from './frozenWindow';
import type { FrozenWindow } from './frozenWindow';

/** Moments of the first phase, in seconds. */
const dragStart = 0.45;
const crash = 2.2;
/** Seconds between two copies the dragged window leaves behind. */
const copyInterval = 0.035;

/** Parts of the last phase. */
const restartStart = 0.18;
const loadStart = 0.48;
/** Columns of pixels in each step of loading the new photo. */
const loadingSteps = [7, 14, 28, 56, 112];

/**
 * The photo stops responding, smears copies of its window around and ends in a
 * blue screen, which counts until the result is ready and then restarts.
 */
export class CrashEffect implements ConversionEffect {
    readonly durations = { destroy: 2.8, hold: 1.4, rebuild: 2 };

    private window: FrozenWindow | null = null;

    start(scene: Scene) {
        this.window = drawFrozenWindow(scene, messages.crash.windowTitle);
    }

    /** Every frame follows from the elapsed time alone. */
    update() {}

    draw(scene: Scene) {
        const { context, rect, phase, elapsed, progress } = scene;

        drawBar(context, rect);

        switch (phase) {
            case 'destroy':
                if (elapsed < dragStart) {
                    this.drawFrozenPhoto(scene);
                } else if (elapsed < crash) {
                    this.drawDragging(scene);
                } else {
                    this.drawProgress(scene, (elapsed - crash) * 15);
                }

                break;
            case 'hold':
                this.drawProgress(scene, countUp(elapsed));

                break;
            case 'rebuild':
                if (progress < restartStart) {
                    this.drawProgress(scene, 100);
                } else if (progress < loadStart) {
                    drawRestart(context, screenOf(scene), elapsed);
                } else {
                    drawLoading(
                        scene,
                        (progress - loadStart) / (1 - loadStart),
                    );
                }
        }
    }

    dispose() {
        this.window = null;
    }

    private drawFrozenPhoto({ context, photo, rect, elapsed }: Scene) {
        const { x, y, width, height } = rect;

        context.drawImage(photo, x, y, width, height);

        if (elapsed > 0.12) {
            drawVeil(context, x, y, width, height);
            drawCursor(context, x + width * 0.5, y + height * 0.45);
        }
    }

    private drawDragging(scene: Scene) {
        const { context, elapsed } = scene;
        const { window } = this;

        if (!window) {
            return;
        }

        const copies = Math.floor((elapsed - dragStart) / copyInterval);
        let place = dragPath(scene, window, 0);

        for (let copy = 0; copy <= copies; copy++) {
            place = dragPath(scene, window, copy * copyInterval);
            context.drawImage(
                window.image,
                place.x,
                place.y,
                window.width,
                window.height,
            );
        }

        drawCursor(context, place.x + window.width * 0.45, place.y + 11);
    }

    private drawProgress(scene: Scene, percent: number) {
        const { description, progress, code } = messages.crash;

        drawBlueScreen(scene.context, screenOf(scene), {
            description,
            progress: progress(Math.floor(percent)),
            code,
        });
    }
}

/** Climbs in uneven jumps, slower and slower, and never gets to 100. */
function countUp(seconds: number): number {
    const jump = Math.floor(seconds / 0.22) * 0.22;

    return 9 + 90 * (1 - Math.exp(-jump / 2.4));
}

/** Corner of the window after so many seconds of being dragged around. */
function dragPath(
    { width, height, rect }: Scene,
    window: FrozenWindow,
    seconds: number,
) {
    const room = {
        x: Math.max((width - window.width) / 2 - 8, 0),
        y: Math.max((height - window.height) / 2 - 8, 0),
    };
    const reach = {
        x: Math.min(room.x, Math.max(rect.width * 0.34, 60)),
        y: Math.min(room.y, rect.height * 0.26),
    };

    return {
        x: (width - window.width) / 2 + Math.sin(seconds * 4.6) * reach.x,
        y: (height - window.height) / 2 + Math.sin(seconds * 7.3) * reach.y,
    };
}

/** As large as the photo, but never too small for the text. */
function screenOf({ width, height, rect }: Scene): Rect {
    const screen = {
        width: Math.max(rect.width, Math.min(width - 24, 250)),
        height: Math.max(rect.height, Math.min(height - 48, 190)),
    };

    return {
        ...screen,
        x: (width - screen.width) / 2,
        y: rect.y + rect.height - screen.height,
    };
}

/** Shows the new photo in large pixels that get smaller step by step. */
function drawLoading(
    { context, photo, result, rect }: Scene,
    progress: number,
) {
    const image = result ?? photo;
    const { x, y, width, height } = rect;
    const step = Math.floor(progress * (loadingSteps.length + 1));
    const columns = loadingSteps[step];

    if (!columns) {
        context.drawImage(image, x, y, width, height);

        return;
    }

    const pixels = document.createElement('canvas');

    pixels.width = columns;
    pixels.height = Math.max(Math.round((columns * height) / width), 1);
    pixels
        .getContext('2d')
        ?.drawImage(image, 0, 0, pixels.width, pixels.height);

    context.save();
    context.imageSmoothingEnabled = false;
    context.drawImage(pixels, x, y, width, height);
    context.restore();
}
