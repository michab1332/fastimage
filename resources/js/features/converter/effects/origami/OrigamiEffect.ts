import { drawBar } from '../bar';
import { between, clamp, ease } from '../easing';
import vertex from '../mesh.vert.glsl?raw';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { buildCrane, normalOf } from './buildCrane';
import { createSheet, foldPaper } from './foldSheet';
import type { Facet, Fold } from './foldSheet';
import fragment from './origami.frag.glsl?raw';

type Step = Fold & {
    /** Middle of the paper once this fold is done. */
    center: { x: number; y: number };
};

/** The part of the way from a photo to a crane that is spent on folding. */
const foldingShare = 0.7;
const craneYaw = 0.62;
const cranePitch = -0.42;

/**
 * The photo is folded into a packet, which turns around and opens into a paper
 * crane. The crane flaps its wings until the result is ready, then unfolds.
 */
export class OrigamiEffect implements ConversionEffect {
    readonly durations = { destroy: 3, hold: 1.1, rebuild: 2.4 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: true },
    );
    private clock = 0;
    private hasResult = false;

    constructor() {
        const { gl } = this.program;
        gl.enable(gl.DEPTH_TEST);

        this.program.layOutVertices({
            aPosition: 3,
            aNormal: 3,
            aUv: 2,
            aExtra: 1,
        });
    }

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, progress } = scene;
        const { program } = this;
        const folded = phase === 'rebuild' ? 1 - progress : progress;
        const progressOfFolding =
            phase === 'hold' ? 1 : clamp(folded / foldingShare);
        const turned =
            phase === 'hold' ? 1 : ease(between(folded, foldingShare, 1));

        drawBar(context, rect);

        program.prepare(width, height);
        program.gl.clear(program.gl.DEPTH_BUFFER_BIT);
        program.setUniform('uStage', width, height);
        program.setUniform(
            'uCenter',
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
        );
        program.setUniform('uCamera', Math.max(width, height) * 1.6);
        program.setUniform(
            'uMix',
            phase === 'rebuild' ? between(progress, 0, 0.25) : 0,
        );
        program.setUniform('uPaper', clamp(progressOfFolding * 8));
        program.drawTriangles(
            this.buildPaper(scene, progressOfFolding, turned).flatMap(
                toTriangles,
            ),
        );
        context.drawImage(program.canvas, 0, 0, width, height);
    }

    dispose() {
        this.program.dispose();
    }

    private buildPaper(
        { width, height, rect }: Scene,
        folding: number,
        turned: number,
    ): Facet[] {
        const craneSize = Math.min(width * 0.52, height * 0.5);
        // Half a turn and a bit; the packet becomes a crane when seen edge-on.
        const angle = turned * (Math.PI + craneYaw);

        if (angle > Math.PI / 2) {
            const opened = ease(between(turned, 0.55, 1));
            const flap = Math.sin(this.clock * 6);
            const lag = Math.sin(this.clock * 6 - 0.9);
            const crane = buildCrane(
                1.5 + (0.3 + flap * 0.5 - 1.5) * opened,
                lag * 0.4 * opened,
            );
            const lift = (0.06 - flap * 0.05) * opened * craneSize;

            return crane.map((facet) =>
                moveFacet(facet, craneSize, (point) => {
                    const { x, y, z } = view(
                        point,
                        angle - Math.PI,
                        cranePitch * opened,
                    );

                    return { x, y: y + lift, z };
                }),
            );
        }

        const { steps, packetSize } = planFolds(rect.width, rect.height);
        const position = folding * steps.length;
        let facets = [createSheet(rect.width, rect.height)];
        let center = { x: 0, y: 0 };

        for (const [index, step] of steps.entries()) {
            const amount = ease(clamp(position - index));

            if (amount > 0) {
                facets = foldPaper(facets, step, amount);
                center = {
                    x: center.x + (step.center.x - center.x) * amount,
                    y: center.y + (step.center.y - center.y) * amount,
                };
            }
        }

        // Leaning the sheet a little shows the depth of the folds.
        const lean = ease(between(folding, 0, 0.2)) * (1 - turned);
        const scale =
            1 + ((craneSize * 0.85) / packetSize - 1) * clamp(turned * 2.2);

        return facets.map((facet) =>
            moveFacet(facet, scale, ({ x, y, z }) =>
                view(
                    { x: x - center.x * scale, y: y - center.y * scale, z },
                    angle + lean * 0.3,
                    lean * 0.35,
                ),
            ),
        );
    }
}

/**
 * In half behind, in half to the front, then both lower corners towards the
 * middle. This way the photo stays on the outside.
 */
function planFolds(
    width: number,
    height: number,
): { steps: Step[]; packetSize: number } {
    const box = {
        left: -width / 2,
        right: width / 2,
        top: -height / 2,
        bottom: height / 2,
    };
    const steps: Step[] = [];
    const centerOfBox = () => ({
        x: (box.left + box.right) / 2,
        y: (box.top + box.bottom) / 2,
    });

    for (const side of [-1, 1] as const) {
        const { x, y } = centerOfBox();
        const isWide = box.right - box.left >= box.bottom - box.top;

        if (isWide) {
            box.right = x;
        } else {
            box.bottom = y;
        }

        steps.push({
            x,
            y,
            towards: isWide ? { x: 1, y: 0 } : { x: 0, y: 1 },
            side,
            center: centerOfBox(),
        });
    }

    const center = centerOfBox();
    const leg = Math.min(box.right - center.x, box.bottom - box.top);

    for (const direction of [1, -1]) {
        const corner = direction === 1 ? box.right : box.left;

        steps.push({
            x: corner - leg * direction,
            y: box.bottom,
            towards: { x: Math.SQRT1_2 * direction, y: Math.SQRT1_2 },
            side: 1,
            center,
        });
    }

    return {
        steps,
        packetSize: Math.max(box.right - box.left, box.bottom - box.top),
    };
}

function moveFacet(
    facet: Facet,
    scale: number,
    move: (point: Vector) => Vector,
): Facet {
    return facet.map(({ x, y, z, u, v }) => ({
        ...move({ x: x * scale, y: y * scale, z: z * scale }),
        u,
        v,
    }));
}

function view(point: Vector, yaw: number, pitch: number): Vector {
    return rotate(
        rotate(point, { x: 0, y: 1, z: 0 }, yaw),
        { x: 1, y: 0, z: 0 },
        pitch,
    );
}

function toTriangles(facet: Facet): number[] {
    const normal = normalOf(facet);
    const average = (key: keyof Facet[number]) =>
        facet.reduce((sum, point) => sum + point[key], 0) / facet.length;
    const middle = {
        x: average('x'),
        y: average('y'),
        z: average('z'),
        u: average('u'),
        v: average('v'),
    };
    const vertices: number[] = [];
    const add = (
        { x, y, z, u, v }: Facet[number],
        distanceToEdge: number,
    ): void => {
        vertices.push(
            x,
            y,
            z,
            normal.x,
            normal.y,
            normal.z,
            u,
            v,
            distanceToEdge,
        );
    };

    for (const [index, corner] of facet.entries()) {
        const next = facet[(index + 1) % facet.length] ?? corner;

        add(middle, distanceToLine(middle, corner, next));
        add(corner, 0);
        add(next, 0);
    }

    return vertices;
}

function distanceToLine(point: Vector, from: Vector, to: Vector): number {
    const line = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    const arm = {
        x: point.x - from.x,
        y: point.y - from.y,
        z: point.z - from.z,
    };

    return (
        Math.hypot(
            line.y * arm.z - line.z * arm.y,
            line.z * arm.x - line.x * arm.z,
            line.x * arm.y - line.y * arm.x,
        ) / (Math.hypot(line.x, line.y, line.z) || 1)
    );
}
