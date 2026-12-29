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

/**
 * Pulls a flat outline along the z axis; the profile says how large it is at
 * each height. A size of 0 closes the end.
 */
export function loft(
    outline: Point[],
    profile: [height: number, size: number][],
    isRound = false,
): Vertex[] {
    const vertices: Vertex[] = [];
    const bottom = profile[0]?.[0] ?? 0;
    const length = (profile.at(-1)?.[0] ?? 1) - bottom;

    for (const [index, [height, size]] of profile.entries()) {
        const [nextHeight, nextSize] = profile[index + 1] ?? [height, size];

        for (const [side, start] of outline.entries()) {
            const end = outline[(side + 1) % outline.length] ?? start;
            const flat = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
            const at = (point: Point, isNext: boolean): Vertex => {
                const facing = isRound
                    ? point
                    : { x: end.y - start.y, y: start.x - end.x };
                const width = Math.hypot(facing.x, facing.y) || 1;
                const reach = isRound
                    ? Math.hypot(point.x, point.y)
                    : (flat.x * facing.x + flat.y * facing.y) / width;
                const rise = nextHeight - height;
                const slope = (nextSize - size) * reach;
                const steepness = Math.hypot(rise, slope) || 1;
                const scale = isNext ? nextSize : size;
                const z = isNext ? nextHeight : height;

                return {
                    position: { x: point.x * scale, y: point.y * scale, z },
                    normal: {
                        x: ((facing.x / width) * rise) / steepness,
                        y: ((facing.y / width) * rise) / steepness,
                        z: -slope / steepness,
                    },
                    u: (z - bottom) / length,
                    v: side + (point === end ? 1 : 0),
                };
            };

            vertices.push(at(start, false), at(end, false), at(end, true));
            vertices.push(at(start, false), at(end, true), at(start, true));
        }
    }

    return vertices;
}

/** An outline of radius 1 for round solids. */
export function circle(sides: number): Point[] {
    return Array.from({ length: sides }, (_, index) => {
        const angle = (index / sides) * Math.PI * 2;

        return { x: Math.cos(angle), y: Math.sin(angle) };
    });
}
