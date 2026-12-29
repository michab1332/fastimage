import type { Point } from './glass/shatter';
import vertex from './mesh.vert.glsl?raw';
import { PhotoProgram } from './PhotoProgram';
import type { Scene } from './types';
import type { Vector } from './vector';

/** A corner of a triangle. Three in a row make one. */
export type Vertex = {
    position: Vector;
    normal: Vector;
    /** How far along the solid it lies, from 0 to 1. */
    u: number;
    /** The number of the side plus how far across that side it lies. */
    v: number;
};

export function createMeshProgram(fragment: string): PhotoProgram {
    const program = new PhotoProgram({ vertex, fragment }, { antialias: true });
    const { gl } = program;

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    program.layOutVertices({ aPosition: 3, aNormal: 3, aUv: 2, aExtra: 1 });

    return program;
}

/** Clears the canvas and points the camera at the middle of the photo. */
export function aimCamera(
    program: PhotoProgram,
    { width, height, rect }: Scene,
    distance: number,
) {
    program.setUniform('uPixelRatio', program.prepare(width, height));
    program.gl.clear(program.gl.DEPTH_BUFFER_BIT);
    program.setUniform('uStage', width, height);
    program.setUniform(
        'uCenter',
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
    );
    program.setUniform('uCamera', distance);
}

export function pushVertex(
    vertices: number[],
    { x, y, z }: Vector,
    normal: Vector,
    u: number,
    v: number,
    extra: number,
) {
    vertices.push(x, y, z, normal.x, normal.y, normal.z, u, v, extra);
}

type Ring = [height: number, size: number];

/**
 * Pulls a flat outline along the z axis; the profile says how large it is at
 * each height. A size of 0 closes the end. Round solids get no visible edges.
 */
export function loft(
    outline: Point[],
    profile: Ring[],
    isRound = false,
): Vertex[] {
    const vertices: Vertex[] = [];
    const bottom = profile[0]?.[0] ?? 0;
    const length = (profile.at(-1)?.[0] ?? 1) - bottom;

    for (const [index, ring] of profile.entries()) {
        const next = profile[index + 1];

        if (!next) {
            break;
        }

        for (const [side, start] of outline.entries()) {
            const end = outline[(side + 1) % outline.length] ?? start;
            const facing = { x: end.y - start.y, y: start.x - end.x };
            const reach =
                (start.x * facing.x + start.y * facing.y) /
                (Math.hypot(facing.x, facing.y) || 1);
            const slope = slopeOf(ring, next, reach);
            const before = slopeOf(profile[index - 1] ?? ring, ring, reach);
            const after = slopeOf(next, profile[index + 2] ?? next, reach);
            const slopes = isRound
                ? [middleSlope(before, slope), middleSlope(slope, after)]
                : [slope, slope];
            const at = (point: Point, step: 0 | 1): Vertex => {
                const [z, size] = step === 0 ? ring : next;
                const { out, up } = slopes[step] ?? slope;
                const away = isRound ? point : facing;
                const width = Math.hypot(away.x, away.y) || 1;

                return {
                    position: { x: point.x * size, y: point.y * size, z },
                    normal: {
                        x: (away.x / width) * out,
                        y: (away.y / width) * out,
                        z: up,
                    },
                    u: (z - bottom) / length,
                    v: side + (point === end ? 1 : 0),
                };
            };

            vertices.push(at(start, 0), at(end, 0), at(end, 1));
            vertices.push(at(start, 0), at(end, 1), at(start, 1));
        }
    }

    return vertices;
}

type Slope = { out: number; up: number };

/** How much the side between two rings faces outwards and upwards. */
function slopeOf(
    [height, size]: Ring,
    [nextHeight, nextSize]: Ring,
    reach: number,
): Slope {
    const out = nextHeight - height;
    const up = (size - nextSize) * reach;
    const length = Math.hypot(out, up) || 1;

    return { out: out / length, up: up / length };
}

function middleSlope(one: Slope, other: Slope): Slope {
    const out = one.out + other.out;
    const up = one.up + other.up;
    const length = Math.hypot(out, up) || 1;

    return { out: out / length, up: up / length };
}

/** An outline of radius 1 for round solids. */
export function circle(sides: number): Point[] {
    return Array.from({ length: sides }, (_, index) => {
        const angle = (index / sides) * Math.PI * 2;

        return { x: Math.cos(angle), y: Math.sin(angle) };
    });
}
