import type { Point } from '../glass/shatter';
import { circle, loft } from '../solids';
import type { Vertex } from '../solids';

/** What a triangle shows; the shader gets these numbers. */
export const surfaces = {
    photo: 0,
    stone: 1,
    metal: 2,
    leather: 3,
    sky: 4,
    plasma: 5,
    lightning: 6,
    plainMetal: 7,
};

export type HammerVertex = Vertex & { surface: number };

/** The height of the whole hammer, when its head is 1 long. */
export const hammerHeight = 1.62;

/** Stands on the origin with its handle up, along the z axis. */
export function buildHammer(): HammerVertex[] {
    const half = 0.27;
    const flat = 0.2;
    const outline: Point[] = [
        { x: half, y: -flat },
        { x: half, y: flat },
        { x: flat, y: half },
        { x: -flat, y: half },
        { x: -half, y: flat },
        { x: -half, y: -flat },
        { x: -flat, y: -half },
        { x: flat, y: -half },
    ];
    const head = loft(outline, [
        [-0.5, 0],
        [-0.5, 0.7],
        [-0.42, 0.98],
        [-0.405, 1],
        [-0.32, 1],
        [-0.305, 0.93],
        [0.305, 0.93],
        [0.32, 1],
        [0.405, 1],
        [0.42, 0.98],
        [0.5, 0.7],
        [0.5, 0],
    ]).map((vertex) => ({
        ...vertex,
        // The head was made upright, so lay it down.
        position: {
            x: vertex.position.z,
            y: vertex.position.x,
            z: vertex.position.y + half,
        },
        normal: {
            x: vertex.normal.z,
            y: vertex.normal.x,
            z: vertex.normal.y,
        },
        surface: surfaces.metal,
    }));
    const round = circle(20);
    const fittings = [
        loft(
            round,
            [
                [0.5, 0.13],
                [0.56, 0.13],
                [0.6, 0.1],
                [0.63, 0.1],
                [0.65, 0.075],
            ],
            true,
        ),
        loft(
            round,
            [
                [1.33, 0.05],
                [1.34, 0.085],
                [1.37, 0.1],
                [1.42, 0.1],
                [1.45, 0.085],
                [1.47, 0.05],
                [1.475, 0],
            ],
            true,
        ),
    ].flat();
    const grip = loft(
        round,
        [
            [0.62, 0.066],
            [0.95, 0.072],
            [1.34, 0.066],
        ],
        true,
    );

    return [
        ...head,
        ...fittings.map((vertex) => ({
            ...vertex,
            surface: surfaces.plainMetal,
        })),
        ...[...grip, ...buildStrap()].map((vertex) => ({
            ...vertex,
            surface: surfaces.leather,
        })),
    ];
}

/** A loop of leather at the end of the handle. */
function buildStrap(): Vertex[] {
    const steps = 22;
    const sides = 8;
    const vertices: Vertex[] = [];
    const at = (step: number, side: number): Vertex => {
        const around = (step / steps) * Math.PI * 2;
        const across = (side / sides) * Math.PI * 2;
        const normal = {
            x: Math.sin(around) * Math.cos(across),
            y: Math.sin(across),
            z: -Math.cos(around) * Math.cos(across),
        };

        return {
            position: {
                x: Math.sin(around) * 0.075 + normal.x * 0.013,
                y: normal.y * 0.026,
                z: 1.54 - Math.cos(around) * 0.085 + normal.z * 0.013,
            },
            normal,
            u: step / steps,
            v: (side / sides) * 20,
        };
    };

    for (let step = 0; step < steps; step++) {
        for (let side = 0; side < sides; side++) {
            vertices.push(at(step, side), at(step + 1, side));
            vertices.push(at(step + 1, side + 1), at(step, side));
            vertices.push(at(step + 1, side + 1), at(step, side + 1));
        }
    }

    return vertices;
}

/** A braided ornament; the brighter, the higher it stands out of the metal. */
export function drawEngraving(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    const width = 1024;
    const height = 512;

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');

    if (!context) {
        return canvas;
    }

    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    context.lineCap = 'round';
    context.lineJoin = 'round';

    const left = 236;
    const right = width - left;
    const waves = 2;
    const strands = 3;
    const pieces = 120;
    const strandY = (strand: number, along: number) =>
        height / 2 +
        Math.sin((along * waves + strand / strands) * Math.PI * 2) * 128;

    // Short pieces drawn from the lowest to the highest make the strands cross.
    const segments = Array.from({ length: strands * pieces }, (_, index) => {
        const strand = index % strands;
        const along = Math.floor(index / strands) / pieces;
        const angle = (along * waves + strand / strands) * Math.PI * 2;

        return { strand, along, level: Math.sin(angle * 2 + 0.6) };
    }).sort((one, other) => one.level - other.level);

    for (const { strand, along } of segments) {
        for (const [color, thickness] of [
            ['#000', 64],
            ['#888', 46],
            ['#fff', 30],
        ] as const) {
            context.strokeStyle = color;
            context.lineWidth = thickness;
            context.lineCap = color === '#000' ? 'butt' : 'round';
            context.beginPath();

            for (const end of [along, along + 1.4 / pieces]) {
                context.lineTo(
                    left + (right - left) * end,
                    strandY(strand, end),
                );
            }

            context.stroke();
        }
    }

    context.strokeStyle = '#ddd';
    context.lineWidth = 12;
    context.lineCap = 'butt';

    for (const y of [34, height - 34]) {
        context.beginPath();
        context.moveTo(left - 20, y);
        context.lineTo(right + 20, y);
        context.stroke();
    }

    // Notches on both raised bands.
    for (const x of [140, width - 140]) {
        for (let notch = 0; notch < 7; notch++) {
            const y = 50 + (notch / 6) * (height - 100);

            context.beginPath();
            context.moveTo(x - 24, y - 18);
            context.lineTo(x + 24, y);
            context.lineTo(x - 24, y + 18);
            context.stroke();
        }
    }

    return canvas;
}
