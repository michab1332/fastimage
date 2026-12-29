import { drawBar } from '../bar';
import { between, clamp, ease } from '../easing';
import { shatter } from '../glass/shatter';
import type { Point } from '../glass/shatter';
import vertex from '../mesh.vert.glsl?raw';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { aim, buildBullet } from './buildBullet';
import fragment from './bullettime.frag.glsl?raw';

type Chunk = {
    corners: Point[];
    center: Point;
    /** Where it hangs in frozen time, relative to its place in the wall. */
    offset: Vector;
    axis: Vector;
    angle: number;
};

/** What a triangle shows; the shader gets these numbers. */
const surfaces = { photo: 0, plaster: 1, bullet: 2, ripple: 3 };

/** When the bullet reaches the wall, in seconds. */
const impactTime = 0.8;
/** Radians per second at which the camera goes around the frozen wall. */
const orbitSpeed = 1.15;
const rippleCount = 9;

const bullet = buildBullet();
const spread = (range: number) => (Math.random() * 2 - 1) * range;
const easeOut = (t: number) => 1 - (1 - t) ** 5;

/**
 * A bullet goes through the photo, which bursts like a plaster wall. Time stops
 * and the camera circles around until the result is ready; then time runs back.
 */
export class BulletTimeEffect implements ConversionEffect {
    readonly durations = { destroy: 2.3, hold: 1.3, rebuild: 2.5 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: true },
    );
    private chunks: Chunk[] = [];
    /** Position within the photo, from 0 to 1. */
    private readonly impact: Point = {
        x: 0.5 + spread(0.1),
        y: 0.46 + spread(0.1),
    };
    /** Size of the photo when it broke; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private orbit = 0;
    /** Where the camera was when time turned back. */
    private lastOrbit: number | null = null;
    /** Even frozen time creeps forward a little. */
    private creep = 0;
    private hasResult = false;

    constructor() {
        const { gl } = this.program;
        gl.enable(gl.DEPTH_TEST);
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
        this.chunks = shatter(width, height, impact).map((corners) =>
            createChunk(corners, impact, Math.max(width, height)),
        );
    }

    update(scene: Scene, seconds: number) {
        const { phase, elapsed, progress, result, rect } = scene;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }

        if (phase === 'rebuild') {
            this.lastOrbit ??= this.orbit;

            const fullTurn = Math.PI * 2;
            const front = Math.ceil(this.lastOrbit / fullTurn) * fullTurn;

            this.orbit =
                this.lastOrbit +
                (front - this.lastOrbit) * ease(between(progress, 0, 0.88));

            return;
        }

        const speed = phase === 'hold' ? 1 : ease(between(elapsed, 0.6, 1.6));

        this.orbit += orbitSpeed * speed * seconds;

        if (phase === 'hold') {
            this.creep += (0.1 - this.creep) * Math.min(seconds * 0.4, 1);
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, progress } = scene;
        const { program } = this;
        const { gl } = program;
        const frozen = this.frozenness(scene);

        drawDarkness(scene, frozen);
        drawBar(context, rect);

        program.setUniform('uPixelRatio', program.prepare(width, height));
        gl.clear(gl.DEPTH_BUFFER_BIT);
        program.setUniform('uStage', width, height);
        program.setUniform(
            'uCenter',
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
        );
        program.setUniform('uCamera', Math.max(rect.width, rect.height) * 2.4);
        program.setUniform('uFrozen', frozen);
        program.setUniform(
            'uMix',
            phase === 'rebuild' ? between(progress, 0.1, 0.45) : 0,
        );

        const solid: number[] = [];
        const ripples: number[] = [];

        this.addWall(solid, scene);
        this.addBullet(solid, ripples, scene);
        program.drawTriangles(solid);

        if (ripples.length > 0) {
            gl.depthMask(false);
            program.drawTriangles(ripples);
            gl.depthMask(true);
        }

        context.drawImage(program.canvas, 0, 0, width, height);
    }

    dispose() {
        this.program.dispose();
    }

    private frozenness({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return ease(clamp(elapsed / 0.55));
            case 'hold':
                return 1;
            case 'rebuild':
                return 1 - ease(between(progress, 0.78, 1));
        }
    }

    /** 0 for a whole wall, about 1 for one that has burst. */
    private burst({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return easeOut(
                    between(elapsed, impactTime, this.durations.destroy),
                );
            case 'hold':
                return 1 + this.creep;
            case 'rebuild':
                return (
                    (1 + this.creep) * (1 - ease(between(progress, 0, 0.72)))
                );
        }
    }

    /** Distance of the bullet past the wall, in sizes of the photo. */
    private flight(scene: Scene): number {
        const start = -0.95;
        const { phase, elapsed, progress } = scene;

        if (phase === 'destroy' && elapsed < impactTime) {
            return start * (1 - elapsed / impactTime);
        }

        if (phase === 'rebuild' && progress > 0.6) {
            return start * between(progress, 0.6, 0.85);
        }

        return (
            0.55 *
            (phase === 'rebuild'
                ? (1 + this.creep) * (1 - ease(progress / 0.6))
                : this.burst(scene))
        );
    }

    /** The camera also steps back a little to fit the flying pieces in. */
    private viewPlace(point: Vector, scene: Scene): Vector {
        const { x, y, z } = this.view(point, scene);
        const zoom = 1 - this.frozenness(scene) * 0.17;

        return { x: x * zoom, y: y * zoom, z: z * zoom };
    }

    /** Turns a direction the way the camera sees it. */
    private view(point: Vector, scene: Scene): Vector {
        return rotate(
            rotate(point, { x: 0, y: 1, z: 0 }, this.orbit),
            { x: 1, y: 0, z: 0 },
            this.frozenness(scene) * -0.16,
        );
    }

    private addWall(vertices: number[], scene: Scene) {
        const { width, height } = this.size;
        const scale = scene.rect.width / width;
        const thickness = Math.max(width, height) * 0.034;
        const burst = this.burst(scene);

        for (const { corners, center, offset, axis, angle } of this.chunks) {
            const turn = (point: Vector) =>
                burst === 0 ? point : rotate(point, axis, angle * burst);
            const place = ({ x, y }: Point, z: number): Vector => {
                const turned = turn({ x: x - center.x, y: y - center.y, z });

                return this.viewPlace(
                    {
                        x:
                            (center.x - width / 2 + turned.x) * scale +
                            offset.x * burst * scale,
                        y:
                            (center.y - height / 2 + turned.y) * scale +
                            offset.y * burst * scale,
                        z: (turned.z + offset.z * burst) * scale,
                    },
                    scene,
                );
            };
            const add = (
                point: Point,
                z: number,
                normal: Vector,
                surface: number,
            ) => {
                const position = place(point, z);

                vertices.push(
                    position.x,
                    position.y,
                    position.z,
                    normal.x,
                    normal.y,
                    normal.z,
                    point.x / width,
                    point.y / height,
                    surface,
                );
            };
            const front = this.view(turn({ x: 0, y: 0, z: 1 }), scene);
            const back = this.view(turn({ x: 0, y: 0, z: -1 }), scene);

            for (const [index, corner] of corners.entries()) {
                const next = corners[(index + 1) % corners.length] ?? corner;
                const length =
                    Math.hypot(next.x - corner.x, next.y - corner.y) || 1;
                const side = this.view(
                    turn({
                        x: (next.y - corner.y) / length,
                        y: (corner.x - next.x) / length,
                        z: 0,
                    }),
                    scene,
                );

                add(center, 0, front, surfaces.photo);
                add(corner, 0, front, surfaces.photo);
                add(next, 0, front, surfaces.photo);

                // The picture goes right through, so that it is seen from behind too.
                add(center, -thickness, back, surfaces.photo);
                add(corner, -thickness, back, surfaces.photo);
                add(next, -thickness, back, surfaces.photo);

                add(corner, 0, side, surfaces.plaster);
                add(next, 0, side, surfaces.plaster);
                add(next, -thickness, side, surfaces.plaster);
                add(corner, 0, side, surfaces.plaster);
                add(next, -thickness, side, surfaces.plaster);
                add(corner, -thickness, side, surfaces.plaster);
            }
        }
    }

    private addBullet(vertices: number[], ripples: number[], scene: Scene) {
        const { rect, phase, elapsed, progress } = scene;
        const reach = Math.max(rect.width, rect.height);
        const flight = this.flight(scene);
        const visible =
            phase === 'destroy'
                ? between(elapsed, 0, 0.18)
                : phase === 'rebuild'
                  ? 1 - between(progress, 0.72, 0.85)
                  : 1;

        if (visible === 0) {
            return;
        }

        const direction = { x: 0.5, y: 0.08, z: -0.862 };
        const at = (distance: number): Vector => ({
            x: (this.impact.x - 0.5) * rect.width + direction.x * distance,
            y: (this.impact.y - 0.5) * rect.height + direction.y * distance,
            z: direction.z * distance,
        });
        const add = (
            target: number[],
            position: Vector,
            normal: Vector,
            opacity: number,
            surface: number,
        ) => {
            const seen = this.viewPlace(position, scene);
            const lit = this.view(normal, scene);

            target.push(
                seen.x,
                seen.y,
                seen.z,
                lit.x,
                lit.y,
                lit.z,
                opacity,
                0,
                surface,
            );
        };
        const nose = at(flight * reach);
        const length = reach * 0.17 * visible;

        for (const { position, normal } of bullet) {
            const turned = aim(position, direction);

            add(
                vertices,
                {
                    x: nose.x + turned.x * length,
                    y: nose.y + turned.y * length,
                    z: nose.z + turned.z * length,
                },
                aim(normal, direction),
                1,
                surfaces.bullet,
            );
        }

        // The farther behind the bullet, the wider and fainter the ripples.
        for (let index = 0; index < rippleCount; index++) {
            const behind = 0.17 + index * 0.085;
            const middle = at((flight - behind) * reach);
            const radius = reach * (0.045 + index * 0.0115) * visible;
            const opacity = 0.75 * (1 - index / rippleCount) * visible;

            addRing(radius, reach * 0.011, opacity, (point, strength) => {
                const turned = aim(point, direction);

                add(
                    ripples,
                    {
                        x: middle.x + turned.x,
                        y: middle.y + turned.y,
                        z: middle.z + turned.z,
                    },
                    direction,
                    strength,
                    surfaces.ripple,
                );
            });
        }
    }
}

/** A flat ring that is brightest along its outer edge. */
function addRing(
    radius: number,
    thickness: number,
    opacity: number,
    add: (point: Vector, opacity: number) => void,
) {
    const segments = 36;
    const at = (segment: number, distance: number): Vector => {
        const angle = (segment / segments) * Math.PI * 2;

        return {
            x: Math.cos(angle) * distance,
            y: Math.sin(angle) * distance,
            z: 0,
        };
    };

    for (const [from, to, inner, outer] of [
        [radius - thickness * 3, radius, 0, opacity],
        [radius, radius + thickness, opacity, 0],
    ] as const) {
        for (let segment = 0; segment < segments; segment++) {
            add(at(segment, from), inner);
            add(at(segment, to), outer);
            add(at(segment + 1, to), outer);
            add(at(segment, from), inner);
            add(at(segment + 1, to), outer);
            add(at(segment + 1, from), inner);
        }
    }
}

function createChunk(corners: Point[], impact: Point, reach: number): Chunk {
    const center = {
        x: corners.reduce((sum, { x }) => sum + x, 0) / corners.length,
        y: corners.reduce((sum, { y }) => sum + y, 0) / corners.length,
    };
    const away = { x: center.x - impact.x, y: center.y - impact.y };
    const distance = Math.hypot(away.x, away.y) || 1;
    // The wall stays standing far from the hole, only loosened.
    const force = clamp(1 - distance / reach) ** 2.6;
    const push = (force * 0.17 + 0.015) * reach;
    const tilt = Math.random() * Math.PI * 2;

    return {
        corners,
        center,
        offset: {
            x: (away.x / distance) * push + spread(0.03 * reach) * force,
            y: (away.y / distance) * push + spread(0.03 * reach) * force,
            // Most of it is carried on by the bullet, the rest splashes back.
            z: (Math.random() - 0.68) * (force * 0.95 + 0.05) * reach,
        },
        axis: { x: Math.cos(tilt), y: Math.sin(tilt), z: 0 },
        angle: spread(0.2 + force * 2.4),
    };
}

/** A dim surrounding that fades out before the edges of the stage. */
function drawDarkness({ context, width, height }: Scene, strength: number) {
    const shade = context.createRadialGradient(0, 0, 0, 0, 0, 1);

    shade.addColorStop(0, `rgb(5 20 12 / ${strength * 0.92})`);
    shade.addColorStop(0.55, `rgb(5 20 12 / ${strength * 0.82})`);
    shade.addColorStop(0.8, `rgb(5 20 12 / ${strength * 0.32})`);
    shade.addColorStop(1, 'rgb(5 20 12 / 0)');

    context.save();
    context.translate(width / 2, height / 2);
    context.scale(width / 2, height / 2);
    context.fillStyle = shade;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
}
