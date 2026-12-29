import { random } from '../easing';
import { pushVertex } from '../solids';
import type { Vector } from '../vector';
import { surfaces } from './buildHammer';

/** A broken line between two points; the same seed gives the same line. */
export function jaggedLine(
    from: Vector,
    to: Vector,
    roughness: number,
    seed: number,
): Vector[] {
    const steps = 18;
    const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);

    return Array.from({ length: steps + 1 }, (_, step) => {
        const along = step / steps;
        // Both ends stay where they are.
        const freedom = Math.sin(along * Math.PI) ** 0.6 * roughness * length;
        const stray = (salt: number) =>
            ((random(seed + step * 1.7 + salt) - 0.5) * 0.45 +
                (random(seed + Math.floor(step / 4) * 3.1 + salt) - 0.5)) *
            freedom;

        return {
            x: from.x + (to.x - from.x) * along + stray(0.1),
            y: from.y + (to.y - from.y) * along + stray(0.4),
            z: from.z + (to.z - from.z) * along + stray(0.8),
        };
    });
}

/** Turns a line into a glowing ribbon that faces the viewer. */
export function addRibbon(
    vertices: number[],
    line: Vector[],
    width: number,
    strength: number,
) {
    const normal = { x: 0, y: 0, z: 1 };
    const edges = line.map((point, index) => {
        const before = line[index - 1] ?? point;
        const after = line[index + 1] ?? point;
        const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
        const side = {
            x: (-(after.y - before.y) / length) * width,
            y: ((after.x - before.x) / length) * width,
        };

        return [
            { x: point.x - side.x, y: point.y - side.y, z: point.z },
            { x: point.x + side.x, y: point.y + side.y, z: point.z },
        ] as const;
    });

    for (const [index, [left, right]] of edges.entries()) {
        const next = edges[index + 1];

        if (!next) {
            return;
        }

        for (const [point, across] of [
            [left, -1],
            [right, 1],
            [next[1], 1],
            [left, -1],
            [next[1], 1],
            [next[0], -1],
        ] as const) {
            pushVertex(
                vertices,
                point,
                normal,
                across,
                strength,
                surfaces.lightning,
            );
        }
    }
}
