import { ease } from '../easing';
import type { Rect } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';

const yAxis = { x: 0, y: 1, z: 0 };

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/**
 * Turns the photo around once on its way between two places. At `edgeOn` it is
 * as thin as a line, so it can go behind a figure or in front of it.
 */
export function turnedPhoto(
    from: Rect,
    to: Rect,
    progress: number,
): (u: number, v: number) => Vector {
    const t = ease(progress);
    const width = mix(from.width, to.width, t);
    const height = mix(from.height, to.height, t);
    const center = {
        x: mix(from.x + from.width / 2, to.x + to.width / 2, t),
        y: mix(from.y + from.height / 2, to.y + to.height / 2, t),
    };

    return (u, v) => {
        const point = { x: (u - 0.5) * width, y: (v - 0.5) * height, z: 0 };
        const turned = rotate(point, yAxis, t * Math.PI * 2);

        return {
            x: center.x + turned.x,
            y: center.y + turned.y,
            z: turned.z * 0.5,
        };
    };
}

/** The progress at a quarter of the turn. */
export const edgeOn = 0.33;
