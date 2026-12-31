import { ease } from '../easing';
import type { Rect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const mix = (from: number, to: number, t: number) => from + (to - from) * t;

/** It turns over in the air and lands where the photo stood. */
export function flyingPhoto(
    { rect, height }: Scene,
    from: Rect,
    flight: number,
    sinceLanding: number,
): (u: number, v: number) => Vector {
    const t = ease(flight);
    const size = mix(from.width / rect.width, 1, t);
    const arc = Math.sin(flight * Math.PI);
    const center = {
        x: mix(from.x + from.width / 2, rect.x + rect.width / 2, t),
        y:
            mix(from.y + from.height / 2, rect.y + rect.height / 2, t) -
            arc * height * 0.04,
    };
    const squash =
        sinceLanding > 0
            ? Math.exp(-sinceLanding * 9) * Math.sin(sinceLanding * 26) * 0.09
            : 0;
    const flap = Math.exp(-flight * 7);

    return (u, v) => {
        const point = {
            x: (u - 0.5) * rect.width * size * (1 + squash * 0.4),
            y: (v - 0.5) * rect.height * size,
            z:
                Math.sin(u * 8 - flight * 20) *
                flap *
                Math.min(rect.width, rect.height) *
                0.05,
        };
        const turned = rotate(
            rotate(rotate(point, yAxis, t * Math.PI * 2), xAxis, arc * 0.5),
            zAxis,
            -arc * 0.45,
        );
        const floor = rect.y + rect.height;
        const y = center.y + turned.y;

        return {
            x: center.x + turned.x,
            y: floor - (floor - y) * (1 - squash),
            z: turned.z,
        };
    };
}
