import { rotate } from '../vector';
import type { Vector } from '../vector';

export type SurfacePoint = { position: Vector; normal: Vector };

/** Radius along a bullet that flies towards positive z, both from 0 to 1. */
const outline = [
    [0, 0.82],
    [0.06, 1],
    [0.12, 1],
    [0.14, 0.88],
    [0.18, 0.88],
    [0.2, 1],
    [0.52, 1],
    [0.68, 0.88],
    [0.82, 0.64],
    [0.93, 0.36],
    [1, 0.02],
] as const;
const segments = 18;

/** Triangles of a bullet with its nose at zero, 1 long and 0.4 wide. */
export function buildBullet(): SurfacePoint[] {
    const at = (index: number, segment: number): SurfacePoint => {
        const [z = 0, radius = 0] = outline[index] ?? [];
        const [previousZ = 0, previousRadius = 0] =
            outline[Math.max(index - 1, 0)] ?? [];
        const [nextZ = 0, nextRadius = 0] =
            outline[Math.min(index + 1, outline.length - 1)] ?? [];
        const angle = (segment / segments) * Math.PI * 2;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        const slope =
            ((previousRadius - nextRadius) * 0.2) / (nextZ - previousZ);
        const length = Math.hypot(1, slope);

        return {
            position: { x: x * radius * 0.2, y: y * radius * 0.2, z: z - 1 },
            normal: { x: x / length, y: y / length, z: slope / length },
        };
    };
    const back = { x: 0, y: 0, z: -1 };
    const triangles: SurfacePoint[] = [];

    for (let segment = 0; segment < segments; segment++) {
        for (let index = 0; index < outline.length - 1; index++) {
            const a = at(index, segment);
            const b = at(index + 1, segment);
            const c = at(index + 1, segment + 1);
            const d = at(index, segment + 1);

            triangles.push(a, b, c, a, c, d);
        }

        triangles.push(
            { position: back, normal: back },
            { ...at(0, segment), normal: back },
            { ...at(0, segment + 1), normal: back },
        );
    }

    return triangles;
}

/** Turns something that faces positive z towards another direction. */
export function aim(vector: Vector, direction: Vector): Vector {
    const angle = Math.acos(direction.z);
    const across = Math.hypot(direction.x, direction.y);

    if (across === 0) {
        return vector;
    }

    return rotate(
        vector,
        { x: -direction.y / across, y: direction.x / across, z: 0 },
        angle,
    );
}
