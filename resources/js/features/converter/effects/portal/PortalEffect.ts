import { barHeight, barY, drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, clamp, ease, easeOutBack, random } from '../easing';
import { aimCamera, createMeshProgram, pushVertex } from '../solids';
import type { Vertex } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { drop, visitors } from './buildVisitors';
import fragment from './portal.frag.glsl?raw';

/** What a triangle shows; the shader gets these numbers. */
const surfaces = { photo: 0, gel: 1, halo: 2, goo: 3, eye: 4, visitor: 5 };

const gridSize = 34;
const dropCount = 16;
/** A new visitor jumps out every so many seconds and stays for `visitTime`. */
const visitInterval = 0.95;
const visitTime = 1.75;

const xAxis = { x: 1, y: 0, z: 0 };
const yAxis = { x: 0, y: 1, z: 0 };
const zAxis = { x: 0, y: 0, z: 1 };

const square = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [-1, 1],
] as const;

/**
 * A green portal swallows the photo. Versions of it from other dimensions peek
 * out until the result is ready; then the portal spits the new photo out.
 */
export class PortalEffect implements ConversionEffect {
    readonly durations = { destroy: 2.9, hold: 2, rebuild: 3.4 };

    private readonly program = createMeshProgram(fragment);
    private clock = 0;
    /** Time as the visitors know it; they hurry when the result is ready. */
    private visiting = 0;
    /** How many visitors came before the result did. */
    private visitorCount = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ phase, result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (phase === 'hold') {
            this.visiting += seconds;
            this.visitorCount = Math.ceil(this.visiting / visitInterval);
        } else if (phase === 'rebuild') {
            this.visiting += seconds * 2.4;
        }

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, elapsed, progress } =
            scene;
        const { program } = this;
        const { gl } = program;
        const radius = portalRadius(scene);
        const night = {
            destroy: ease(between(elapsed, 0, 0.7)),
            hold: 1,
            rebuild: 1 - ease(between(progress, 0.66, 0.95)),
        }[phase];

        drawDarkness(scene, night, '20 10 38');
        drawBar(context, rect);

        aimCamera(
            program,
            scene,
            Math.max(rect.width, rect.height, radius) * 2.4,
        );
        program.setUniform('uTime', this.clock);
        program.setUniform('uShowsResult', phase === 'rebuild' ? 1 : 0);
        program.setUniform('uBent', this.bend(scene));
        program.setUniform('uRadius', radius);
        program.setUniform('uRipple', ...this.ripple(scene));

        const solid: number[] = [];
        const glowing: number[] = [];

        this.addPortal(solid, glowing, scene);
        this.addDrops(solid, scene);
        this.addVisitors(solid, scene);
        this.addPhoto(solid, scene);

        gl.depthMask(false);
        program.drawTriangles(glowing);
        gl.depthMask(true);
        program.drawTriangles(solid);

        context.drawImage(program.canvas, 0, 0, width, height);
    }

    dispose() {
        this.program.dispose();
    }

    /** 0 for no portal, 1 for a whole one. */
    private opened({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return (
                    easeOutBack(between(elapsed, 0.35, 1.15)) +
                    // A gulp after the meal.
                    Math.sin(between(elapsed, 2.45, 2.9) * Math.PI) * 0.09
                );
            case 'hold':
                return 1;
            case 'rebuild':
                return (
                    1 +
                    Math.sin(between(progress, 0.1, 0.3) * Math.PI) * 0.08 -
                    ease(between(progress, 0.56, 0.74))
                );
        }
    }

    /** How far the photo is on its way through, from 0 to 1. */
    private swallowed({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return between(elapsed, 1.05, 2.6);
            case 'hold':
                return 1;
            case 'rebuild':
                return 1 - between(progress, 0.17, 0.5);
        }
    }

    private bend(scene: Scene): number {
        const swallowed = this.swallowed(scene);
        const settled = scene.phase === 'rebuild' ? this.jelly(scene) : 0;

        return clamp(swallowed * 5 + settled * 1.5);
    }

    /** The new photo is still soft for a moment. */
    private jelly({ progress }: Scene): number {
        return (
            between(progress, 0.4, 0.5) *
            (1 - between(progress, 0.5, 0.92)) ** 2
        );
    }

    /** 0 while the photo stands as usual, 1 while it hangs in front of the portal. */
    private leaning({ phase, elapsed, progress }: Scene): number {
        switch (phase) {
            case 'destroy':
                return ease(between(elapsed, 0.1, 1.05));
            case 'hold':
                return 1;
            case 'rebuild':
                return 1 - ease(between(progress, 0.54, 0.86));
        }
    }

    /** Turns a direction from the portal the way the camera sees it. */
    private view(direction: Vector, scene: Scene): Vector {
        const leaning = this.leaning(scene);

        return rotate(
            rotate(
                direction,
                yAxis,
                leaning * (-0.42 + Math.sin(this.clock * 0.8) * 0.2),
            ),
            xAxis,
            leaning * (0.12 + Math.sin(this.clock * 0.6 + 1) * 0.08),
        );
    }

    /** Moves a point of the portal to where the camera sees it. */
    private place(point: Vector, scene: Scene): Vector {
        const { rect } = scene;
        const { x, y, z } = this.view(point, scene);
        // A low photo has to go up to the middle of the portal.
        const lift = (rect.height - barHeight) / 2 - portalRadius(scene);

        return { x, y: y + Math.min(lift, 0) * this.leaning(scene), z };
    }

    /** The last crossing of the portal: its place, in radiuses, and its age. */
    private ripple(scene: Scene): [number, number, number] {
        const { phase, elapsed, progress } = scene;

        if (phase === 'destroy') {
            return [0, 0, elapsed > 1.3 ? (elapsed - 1.3) % 0.5 : 9];
        }

        if (phase === 'rebuild' && progress > 0.2) {
            return [0, 0, (progress - 0.2) * this.durations.rebuild];
        }

        const last = Math.min(
            Math.floor(this.visiting / visitInterval),
            this.visitorCount - 1,
        );
        const visit = pathOf(last);
        const age = this.visiting - last * visitInterval;

        return age > visitTime
            ? [visit.to.x, visit.to.y, age - visitTime]
            : [visit.from.x, visit.from.y, age];
    }

    private addPortal(solid: number[], glowing: number[], scene: Scene) {
        const opened = this.opened(scene);

        if (opened <= 0.01) {
            return;
        }

        const radius = portalRadius(scene) * opened;
        const normal = this.view(zAxis, scene);

        for (const [target, reach, surface] of [
            [solid, 1.1, surfaces.gel],
            [glowing, 1.45, surfaces.halo],
        ] as const) {
            for (const [x, y] of square) {
                pushVertex(
                    target,
                    this.place(
                        {
                            x: x * reach * radius,
                            y: y * reach * radius,
                            z: portalDepth(scene),
                        },
                        scene,
                    ),
                    normal,
                    x * reach,
                    y * reach,
                    surface,
                );
            }
        }
    }

    /** Goo that comes off the rim, most of it when the portal opens and closes. */
    private addDrops(vertices: number[], scene: Scene) {
        const { phase, elapsed, progress } = scene;
        const radius = portalRadius(scene);
        const opened = this.opened(scene);
        const splash =
            phase === 'destroy'
                ? between(elapsed, 0.5, 1.5)
                : phase === 'rebuild'
                  ? between(progress, 0.6, 0.86)
                  : 0;

        for (let index = 1; index <= dropCount; index++) {
            const isSplash = index > 5;
            const life = isSplash
                ? splash
                : (this.clock * 0.5 + index * 0.21) % 1;
            const angle = random(index) * Math.PI * 2 + this.clock * 0.2;
            const size =
                radius *
                (0.025 + random(index + 0.3) * 0.04) *
                Math.sin(life * Math.PI) *
                (isSplash ? 1 : clamp(opened));
            const away =
                radius *
                (0.9 + life * (0.12 + random(index + 0.5) * 0.3)) *
                (isSplash ? 1 : opened);

            if (size < 0.2) {
                continue;
            }

            const middle = this.place(
                {
                    x: Math.cos(angle) * away,
                    y: Math.sin(angle) * away + life ** 2 * radius * 0.18,
                    z: portalDepth(scene) + life * radius * 0.35,
                },
                scene,
            );

            addSolid(vertices, drop, middle, size, surfaces.goo);
        }
    }

    private addVisitors(vertices: number[], scene: Scene) {
        const radius = portalRadius(scene);

        if (scene.phase === 'destroy') {
            return;
        }

        for (let index = 0; index < this.visitorCount; index++) {
            const life = (this.visiting - index * visitInterval) / visitTime;
            const visitor = visitors[index % visitors.length];

            if (life <= 0 || life >= 1 || !visitor) {
                continue;
            }

            const { from, to } = pathOf(index);
            const jump = Math.sin(life * Math.PI);
            const size =
                radius * 0.27 * ease(clamp(Math.min(life, 1 - life) * 5));
            const middle = this.place(
                {
                    // The portal faces a little left, so jump to the right.
                    x:
                        (from.x + (to.x - from.x) * life + jump * 0.38) *
                        radius *
                        1.15,
                    y: (from.y + (to.y - from.y) * life - jump * 0.22) * radius,
                    z: portalDepth(scene) + (jump * 1.25 - 0.22) * radius,
                },
                scene,
            );
            // It looks around more than it spins, so that the eyes stay visible.
            const turn = (vector: Vector) =>
                rotate(
                    rotate(
                        vector,
                        yAxis,
                        Math.sin(life * 7 + index) * 0.75 +
                            (life > 0.72 ? (life - 0.72) * 12 : 0),
                    ),
                    { x: 0.6, y: 0, z: 0.8 },
                    Math.sin(life * 5 + index * 2) * 0.4,
                );

            addSolid(
                vertices,
                visitor.body,
                middle,
                size,
                surfaces.visitor + (index % visitors.length),
                turn,
            );

            const glance = Math.sin(this.clock * 3.1 + index) * 0.22;

            for (const eye of visitor.eyes) {
                const { x, y, z } = turn(eye.position);

                addSolid(
                    vertices,
                    drop,
                    {
                        x: middle.x + x * size,
                        y: middle.y + y * size,
                        z: middle.z + z * size,
                    },
                    eye.size * size,
                    surfaces.eye + 0.25 + glance,
                );
            }
        }
    }

    /** The middle of the photo goes first and drags the rest behind it. */
    private addPhoto(vertices: number[], scene: Scene) {
        const { rect, phase } = scene;
        const swallowed = this.swallowed(scene);

        if (swallowed === 1) {
            return;
        }

        const radius = portalRadius(scene);
        const halfDiagonal = Math.hypot(rect.width, rect.height) / 2;
        const leaning = this.leaning(scene);
        const scale =
            1 + (Math.min((radius * 0.82) / halfDiagonal, 1) - 1) * leaning;
        const jelly = phase === 'rebuild' ? this.jelly(scene) : 0;
        const normal = this.view(zAxis, scene);
        const depth = portalDepth(scene) - radius * 0.7;

        const points = Array.from(
            { length: (gridSize + 1) ** 2 },
            (_, index) => {
                const u = (index % (gridSize + 1)) / gridSize;
                const v = Math.floor(index / (gridSize + 1)) / gridSize;
                const x = (u - 0.5) * rect.width * scale;
                const y = (v - 0.5) * rect.height * scale;
                const distance = Math.hypot(x, y) / (halfDiagonal * scale);
                const pulled = ease(
                    between(swallowed, distance * 0.5, distance * 0.5 + 0.5),
                );
                const left = 1 - pulled ** 1.3;
                const spun = rotate(
                    { x: x * left, y: y * left, z: 0 },
                    zAxis,
                    pulled * 2.8,
                );
                const wave =
                    Math.sin(distance * 9 - this.clock * 13) *
                    jelly *
                    radius *
                    0.12;

                return {
                    position: this.place(
                        {
                            x: spun.x,
                            y: spun.y,
                            z: pulled ** 1.4 * depth + wave,
                        },
                        scene,
                    ),
                    u,
                    v,
                    isGone: pulled > 0.985,
                };
            },
        );

        for (let row = 0; row < gridSize; row++) {
            for (let column = 0; column < gridSize; column++) {
                const first = row * (gridSize + 1) + column;
                const below = first + gridSize + 1;
                const corners = [
                    first,
                    first + 1,
                    below + 1,
                    first,
                    below + 1,
                    below,
                ].flatMap((index) => points[index] ?? []);

                if (corners.every(({ isGone }) => isGone)) {
                    continue;
                }

                for (const { position, u, v } of corners) {
                    pushVertex(
                        vertices,
                        position,
                        normal,
                        u,
                        v,
                        surfaces.photo,
                    );
                }
            }
        }
    }
}

/** As large as fits above the bar. */
function portalRadius({ width, rect }: Scene): number {
    const x = rect.x + rect.width / 2;

    return Math.min(x, width - x, (barY(rect, 0) - barHeight) / 2) * 0.98;
}

/** The portal stands a little behind the photo. */
function portalDepth(scene: Scene): number {
    return portalRadius(scene) * -0.16;
}

/** Where a visitor leaves the portal and where it goes back, in radiuses. */
function pathOf(index: number) {
    const angle = index * 2.9 + 2.6;

    return {
        from: { x: Math.cos(angle) * 0.42, y: Math.sin(angle) * 0.3 + 0.1 },
        to: { x: -Math.cos(angle) * 0.42, y: 0.15 - Math.sin(angle) * 0.2 },
    };
}

function addSolid(
    vertices: number[],
    solid: Vertex[],
    middle: Vector,
    size: number,
    surface: number,
    turn = (vector: Vector) => vector,
) {
    for (const { position, normal, u, v } of solid) {
        const { x, y, z } = turn(position);

        pushVertex(
            vertices,
            {
                x: middle.x + x * size,
                y: middle.y + y * size,
                z: middle.z + z * size,
            },
            turn(normal),
            u,
            v,
            surface,
        );
    }
}
