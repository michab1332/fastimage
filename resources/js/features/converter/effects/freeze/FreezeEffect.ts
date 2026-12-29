import { barHeight, barY, drawBar } from '../bar';
import { between, clamp, ease, easeOut, random } from '../easing';
import { distanceToLine, middleOf, shatter } from '../glass/shatter';
import type { Point } from '../glass/shatter';
import vertex from '../mesh.vert.glsl?raw';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Rect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import fragment from './freeze.frag.glsl?raw';

type Piece = {
    corners: Point[];
    center: Point;
    /** When it lets go, as a part of the last phase. */
    fallsAt: number;
    drift: Vector;
    axis: Vector;
    spin: number;
};

const crackEnd = 0.26;
const gravity = 1900;
const snowflakeCount = 26;

const spread = (range: number) => (Math.random() * 2 - 1) * range;

/**
 * Frost grows over the photo until it is locked in ice. When the result is
 * ready, the ice cracks and falls off, and the new photo is under it.
 */
export class FreezeEffect implements ConversionEffect {
    readonly durations = { destroy: 2.8, hold: 1, rebuild: 2.2 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: true },
    );
    private pieces: Piece[] = [];
    /** Position within the photo, from 0 to 1. */
    private readonly impact: Point = {
        x: 0.5 + spread(0.15),
        y: 0.36 + spread(0.12),
    };
    /** Size of the photo when it froze; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private clock = 0;

    constructor() {
        const { gl } = this.program;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        this.program.layOutVertices({
            aPosition: 3,
            aNormal: 3,
            aUv: 2,
            aExtra: 1,
        });
    }

    start({ photo, rect }: Scene) {
        const { width, height } = rect;
        const impact = { x: this.impact.x * width, y: this.impact.y * height };

        this.program.setPhoto(photo, rect);
        this.size = { width, height };
        this.pieces = shatter(width, height, impact)
            .map((corners) => createPiece(corners, impact, rect))
            // The last ones to fall are the farthest from the viewer.
            .sort((a, b) => b.fallsAt - a.fallsAt);
    }

    update(_: Scene, seconds: number) {
        this.clock += seconds;
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, progress } = scene;
        const { photo, result } = scene;
        const { program, size, impact } = this;
        const isRebuilding = phase === 'rebuild';
        const cold =
            phase === 'destroy'
                ? ease(between(progress, 0.25, 1))
                : isRebuilding
                  ? 1 - between(progress, 0.3, 0.8)
                  : 1;

        drawBar(context, rect);
        drawIcicles(context, rect, cold);

        // Under solid ice there is nothing to see.
        if (phase !== 'hold') {
            context.drawImage(
                isRebuilding ? (result ?? photo) : photo,
                rect.x,
                rect.y,
                rect.width,
                rect.height,
            );
        }

        program.setUniform('uPixelRatio', program.prepare(width, height));
        program.setUniform('uStage', width, height);
        program.setUniform(
            'uCenter',
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
        );
        program.setUniform('uCamera', Math.max(rect.width, rect.height) * 2);
        program.setUniform('uSize', size.width, size.height);
        program.setUniform(
            'uGrowth',
            phase === 'destroy' ? progress * 0.75 + ease(progress) * 0.25 : 1,
        );
        program.setUniform(
            'uImpact',
            impact.x * size.width,
            impact.y * size.height,
        );
        program.setUniform(
            'uCracked',
            isRebuilding
                ? Math.hypot(size.width, size.height) *
                      crackSpread(progress / crackEnd)
                : -40,
        );
        // Passes over the ice every few seconds.
        program.setUniform(
            'uGleam',
            phase === 'hold' ? ((this.clock * 0.9) % 2.6) - 0.5 : -1,
        );
        program.drawTriangles(this.buildVertices(scene));
        context.drawImage(program.canvas, 0, 0, width, height);

        drawSnowCap(scene, cold, isRebuilding);
        this.drawSnow(scene, cold);
    }

    dispose() {
        this.program.dispose();
    }

    private buildVertices({ rect, phase, progress }: Scene): number[] {
        const { width, height } = this.size;
        const scale = rect.width / width;
        const vertices: number[] = [];

        for (const piece of this.pieces) {
            const { corners, center, drift, axis } = piece;
            const seconds =
                phase === 'rebuild'
                    ? Math.max(progress - piece.fallsAt, 0) *
                      this.durations.rebuild
                    : 0;
            const angle = piece.spin * seconds;
            const fall = (gravity / 2) * seconds ** 2;

            if (fall > height * 2) {
                continue;
            }

            const turn = (vector: Vector) =>
                seconds === 0 ? vector : rotate(vector, axis, angle);
            const normal = turn({ x: 0, y: 0, z: 1 });
            const add = (point: Point, edge: number) => {
                const turned = turn({
                    x: point.x - center.x,
                    y: point.y - center.y,
                    z: 0,
                });

                vertices.push(
                    (center.x - width / 2 + turned.x + drift.x * seconds) *
                        scale,
                    (center.y -
                        height / 2 +
                        turned.y +
                        drift.y * seconds +
                        fall) *
                        scale,
                    (turned.z + drift.z * seconds) * scale,
                    normal.x,
                    normal.y,
                    normal.z,
                    point.x / width,
                    point.y / height,
                    edge,
                );
            };

            for (const [index, corner] of corners.entries()) {
                const next = corners[(index + 1) % corners.length] ?? corner;

                add(center, distanceToLine(center, corner, next) * scale);
                add(corner, 0);
                add(next, 0);
            }
        }

        return vertices;
    }

    private drawSnow({ context, width, height }: Scene, cold: number) {
        context.save();
        context.strokeStyle = '#ffffff';
        context.lineCap = 'round';

        for (let flake = 1; flake <= snowflakeCount; flake++) {
            const size = 2.5 + random(flake + 0.1) * 4;
            const speed = 0.07 + random(flake + 0.2) * 0.08;
            const down = (random(flake + 0.3) + this.clock * speed) % 1;
            const sway = Math.sin(this.clock * 1.3 + flake) * 12;

            context.save();
            context.translate(
                random(flake + 0.4) * width + sway,
                down * height,
            );
            context.rotate(this.clock * (random(flake + 0.5) - 0.5) * 2);
            context.globalAlpha = cold * Math.sin(down * Math.PI) * 0.95;
            context.lineWidth = size * 0.24;
            context.beginPath();

            for (let arm = 0; arm < 3; arm++) {
                const x = Math.cos((arm * Math.PI) / 3) * size;
                const y = Math.sin((arm * Math.PI) / 3) * size;

                context.moveTo(-x, -y);
                context.lineTo(x, y);
            }

            context.stroke();
            context.restore();
        }

        context.restore();
    }
}

/** Ice cracks in three jerks rather than all at once. */
function crackSpread(t: number): number {
    const step = Math.min(clamp(t) * 3, 2.999);
    const jerk = Math.floor(step);

    return ((jerk + easeOut(clamp((step - jerk) * 2.2))) / 3) ** 1.5 * 1.1;
}

function createPiece(corners: Point[], impact: Point, rect: Rect): Piece {
    const center = middleOf(corners);
    const reach = Math.hypot(rect.width, rect.height);
    const remoteness =
        Math.hypot(center.x - impact.x, center.y - impact.y) / reach;
    const tilt = Math.random() * Math.PI * 2;

    return {
        corners,
        center,
        fallsAt: crackEnd + remoteness * 0.34 + Math.random() * 0.14,
        drift: {
            x: ((center.x - impact.x) / reach) * 160 + spread(40),
            y: -Math.random() * 90,
            z: Math.random() * 0.6 * reach,
        },
        axis: { x: Math.cos(tilt), y: Math.sin(tilt), z: 0 },
        spin: spread(5),
    };
}

/** Snow that settles on top of the ice and slides off once it cracks. */
function drawSnowCap(
    { context, rect, progress }: Scene,
    cold: number,
    isMelting: boolean,
) {
    const gone = isMelting ? between(progress, crackEnd + 0.04, 0.6) : 0;
    const depth = isMelting ? 1 : cold;
    const steps = 24;
    const top = rect.y + 3 + gone ** 2 * rect.height * 0.7;
    const height = (step: number) =>
        Math.sin((step / steps) * Math.PI) ** 0.4 *
        (7 + random(step + 0.5) * 7) *
        depth;

    if (depth === 0 || gone === 1) {
        return;
    }

    context.save();
    context.globalAlpha = 1 - gone;
    context.fillStyle = '#fbfeff';
    context.shadowColor = 'rgb(90 140 180 / 0.45)';
    context.shadowBlur = 5;
    context.shadowOffsetY = 2;
    context.beginPath();
    context.moveTo(rect.x - 5, top);

    for (let step = 0; step < steps; step++) {
        const x = rect.x - 5 + ((step + 0.5) / steps) * (rect.width + 10);
        const next = rect.x - 5 + ((step + 1) / steps) * (rect.width + 10);

        context.quadraticCurveTo(
            x,
            top - height(step + 0.5) * 1.25,
            next,
            top - height(step + 1),
        );
    }

    // Uneven from below as well, where it hangs over the edge.
    for (let step = steps; step > 0; step--) {
        const x = rect.x - 5 + ((step - 0.5) / steps) * (rect.width + 10);
        const next = rect.x - 5 + ((step - 1) / steps) * (rect.width + 10);

        context.quadraticCurveTo(
            x,
            top + (3 + random(step + 0.9) * 12) * depth,
            next,
            top + 2 * depth,
        );
    }

    context.fill();
    context.restore();
}

function drawIcicles(
    context: CanvasRenderingContext2D,
    rect: Rect,
    cold: number,
) {
    const top = barY(rect, 0) + barHeight / 2 - 1;
    const count = Math.max(Math.round(rect.width / 13), 3);
    const step = rect.width / count;

    if (cold === 0) {
        return;
    }

    context.save();

    for (let index = 0; index < count; index++) {
        const length = (6 + random(index + 1) ** 2 * 15) * cold;
        const x =
            rect.x + (index + 0.5 + (random(index + 7) - 0.5) * 0.6) * step;
        const width = step * 0.36;
        const color = context.createLinearGradient(0, top, 0, top + length);

        color.addColorStop(0, '#f4fbff');
        color.addColorStop(1, 'rgb(150 205 235 / 0.75)');
        context.fillStyle = color;
        context.beginPath();
        context.moveTo(x - width, top);
        context.quadraticCurveTo(
            x - width * 0.3,
            top + length * 0.5,
            x,
            top + length,
        );
        context.quadraticCurveTo(
            x + width * 0.3,
            top + length * 0.5,
            x + width,
            top,
        );
        context.fill();
    }

    context.restore();
}
