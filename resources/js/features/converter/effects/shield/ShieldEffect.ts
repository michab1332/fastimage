import { drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, ease, easeOut, easeOutBack, random } from '../easing';
import { castAt, SignCaster } from '../signs/SignCaster';
import {
    aimCamera,
    circle,
    createMeshProgram,
    loft,
    pushVertex,
} from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import { buildShell } from './buildShell';
import type { Plate } from './buildShell';
import fragment from './shield.frag.glsl?raw';

/** What a triangle shows; plates of the shell have their energy there instead. */
const surfaces = { wood: -1, iron: -2, feather: -3, photo: -4 };

type Arrow = {
    /** Where on the shell it hits. */
    from: Vector;
    axis: Vector;
    /** By the clock of the effect, in seconds. */
    hitsAt: number;
};

/** In seconds. */
const closedAt = 2.1;
const flightLasts = 0.32;
const fallLasts = 0.8;
/** When the shell bursts, as a part of the last phase. */
const burstsAt = 0.36;

const yAxis = { x: 0, y: 1, z: 0 };
const color = '255 184 58';

const shell = buildShell(3);
const shaft = loft(
    circle(8),
    [
        [0, 0.014],
        [0.7, 0.014],
    ],
    true,
);
const tip = loft(circle(4), [
    [0, 0],
    [0.09, 0.034],
    [0.1, 0],
]);

/**
 * A shell of golden plates closes around the photo and stops one arrow after
 * another. When it bursts, the converted photo is inside.
 */
export class ShieldEffect implements ConversionEffect {
    readonly durations = { destroy: 3.5, hold: 1, rebuild: 2.4 };

    private readonly program = createMeshProgram(fragment);
    private readonly caster = new SignCaster({
        glyph: 'shield',
        color,
        bends: [0.5, 0.12, 0.1, 1.05, 1.15],
    });
    private arrows: Arrow[] = [];
    private clock = 0;
    private nextArrowAt = closedAt;
    /** How far the photo had turned when the waiting ended. */
    private lastTurn = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
    }

    update({ phase, result, rect }: Scene, seconds: number) {
        this.clock += seconds;
        this.arrows = this.arrows.filter(
            ({ hitsAt }) => this.clock < hitsAt + fallLasts,
        );

        if (phase !== 'rebuild') {
            this.lastTurn = this.sway();

            if (this.clock >= this.nextArrowAt) {
                this.arrows.push(createArrow(this.clock + flightLasts));
                this.nextArrowAt = this.clock + 0.28 + Math.random() * 0.3;
            }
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
        const isRebuilding = phase === 'rebuild';
        const isConverted = isRebuilding && progress > burstsAt;
        const radius = Math.min(width, height) * 0.46;
        const burst = isRebuilding ? between(progress, burstsAt, 1) : 0;
        const charge = isRebuilding
            ? between(progress, 0, burstsAt) ** 2 * (1 - between(burst, 0, 0.4))
            : 0;
        const dark =
            phase === 'destroy'
                ? ease(between(elapsed, 0, 0.6))
                : 1 - ease(between(burst, 0.35, 1));

        drawDarkness(scene, dark, '24 15 4');
        drawBar(context, rect);

        aimCamera(
            program,
            scene,
            Math.max(rect.width, rect.height, radius) * 2.4,
        );
        program.setUniform('uConverted', isConverted ? 1 : 0);
        program.setUniform('uShine', charge);
        program.setUniform('uRadius', radius);
        program.setUniform('uTime', this.clock);

        const solid: number[] = [];
        const plates: number[] = [];

        this.addPhoto(solid, scene, radius, burst);
        this.arrows.forEach((arrow) =>
            addArrow(solid, arrow, this.clock, radius),
        );
        this.addShell(plates, scene, radius, burst, charge);

        program.drawTriangles(solid);
        gl.depthMask(false);
        program.drawTriangles(plates);
        gl.depthMask(true);

        context.drawImage(program.canvas, 0, 0, width, height);
        drawFlash(scene, radius, charge * charge);

        if (phase === 'destroy') {
            this.caster.draw(scene, elapsed);
        }
    }

    dispose() {
        this.program.dispose();
        this.caster.dispose();
    }

    private sway(): number {
        const settled = ease(between(this.clock, castAt, closedAt + 0.4));

        return Math.sin((this.clock - castAt) * 1.5) * 0.55 * settled;
    }

    private addPhoto(
        vertices: number[],
        { rect, phase, progress }: Scene,
        radius: number,
        burst: number,
    ) {
        const inside =
            phase === 'rebuild'
                ? 1 - easeOutBack(between(burst, 0.02, 0.7))
                : ease(between(this.clock, castAt, closedAt - 0.2));
        const small = Math.min(
            (radius * 1.5) / Math.hypot(rect.width, rect.height),
            1,
        );
        const size = 1 + (small - 1) * inside;
        const turn =
            phase === 'rebuild'
                ? this.lastTurn * (1 - ease(between(progress, 0, 0.15))) +
                  ease(between(progress, 0.06, 0.62)) * Math.PI * 4
                : this.lastTurn;
        const float = Math.sin(this.clock * 2.1) * radius * 0.03 * inside;
        const normal = rotate({ x: 0, y: 0, z: 1 }, yAxis, turn);

        for (const [u, v] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
        ] as const) {
            const { x, y, z } = rotate(
                {
                    x: (u - 0.5) * rect.width * size,
                    y: (v - 0.5) * rect.height * size,
                    z: 0,
                },
                yAxis,
                turn,
            );

            pushVertex(
                vertices,
                { x, y: y + float, z },
                normal,
                u,
                v,
                surfaces.photo,
            );
        }
    }

    private addShell(
        vertices: number[],
        { phase, elapsed }: Scene,
        radius: number,
        burst: number,
        charge: number,
    ) {
        const spin = this.clock * 0.22;
        const turned = shell
            .map((plate, index) => ({
                index,
                center: rotate(plate.center, yAxis, spin),
                corners: plate.corners.map((corner) =>
                    rotate(corner, yAxis, spin),
                ),
            }))
            // The farthest go first, because they are seen through the others.
            .sort((a, b) => a.center.z - b.center.z);

        for (const { index, center, corners } of turned) {
            // The shell grows from the sign towards the back.
            const delay = (Math.acos(center.z) / Math.PI) * 0.5;
            const grown =
                phase === 'destroy'
                    ? between(elapsed, castAt + delay, castAt + delay + 0.34)
                    : 1;
            const away = easeOut(burst) * (0.5 + random(index) * 0.9);
            const energy = this.energyAt(center) + charge + (1 - grown);

            if (grown === 0 || burst > 0.75) {
                continue;
            }

            addPlate(
                vertices,
                { center, corners },
                {
                    radius: radius * (1.35 - 0.35 * easeOut(grown) + away),
                    size: 0.965 * easeOut(grown),
                    turn: burst * (2 + random(index + 0.5) * 5),
                    opacity: grown * (1 - ease(between(burst, 0.1, 0.75))),
                    energy: Math.min(energy, 1.3),
                    scale: radius,
                },
            );
        }
    }

    /** Each hit sends a wave over the shell. */
    private energyAt(center: Vector): number {
        return this.arrows.reduce((sum, { from, hitsAt }) => {
            const since = this.clock - hitsAt;

            if (since < 0) {
                return sum;
            }

            const cosine =
                center.x * from.x + center.y * from.y + center.z * from.z;
            const distance = Math.acos(Math.min(Math.max(cosine, -1), 1));
            const wave = Math.exp(-(((distance - since * 3.2) / 0.24) ** 2));

            return (
                sum +
                wave * Math.exp(-since * 3) * 0.8 +
                Math.exp(-distance * 5 - since * 5)
            );
        }, 0);
    }
}

function createArrow(hitsAt: number): Arrow {
    const side = Math.random() < 0.5 ? -1 : 1;
    const from = {
        x: side * (0.35 + Math.random() * 0.65),
        y: -0.75 + Math.random() * 1.1,
        z: 0.15 + Math.random() * 0.5,
    };
    const length = Math.hypot(from.x, from.y, from.z);

    return {
        from: { x: from.x / length, y: from.y / length, z: from.z / length },
        axis: { x: 0.35 * side, y: 0.25, z: -0.9 * side },
        hitsAt,
    };
}

type Pose = {
    radius: number;
    size: number;
    turn: number;
    opacity: number;
    energy: number;
    scale: number;
};

function addPlate(
    vertices: number[],
    { center, corners }: Plate,
    { radius, size, turn, opacity, energy, scale }: Pose,
) {
    const axis = { x: center.z, y: 0, z: -center.x };
    const length = Math.hypot(axis.x, axis.z) || 1;
    const spinAxis = { x: axis.x / length, y: 0, z: axis.z / length };
    const normal = rotate(center, spinAxis, turn);
    const middle = {
        x: center.x * radius,
        y: center.y * radius,
        z: center.z * radius,
    };
    const points = corners.map((corner): Vector => {
        const { x, y, z } = rotate(
            {
                x: (corner.x - center.x) * size,
                y: (corner.y - center.y) * size,
                z: (corner.z - center.z) * size,
            },
            spinAxis,
            turn,
        );

        return {
            x: middle.x + x * scale,
            y: middle.y + y * scale,
            z: middle.z + z * scale,
        };
    });

    for (const [index, point] of points.entries()) {
        const next = points[(index + 1) % points.length] ?? point;

        pushVertex(vertices, middle, normal, 0, opacity, energy);
        pushVertex(vertices, point, normal, 1, opacity, energy);
        pushVertex(vertices, next, normal, 1, opacity, energy);
    }
}

/** It flies in, bounces off the shell and falls down turning. */
function addArrow(
    vertices: number[],
    { from, axis, hitsAt }: Arrow,
    clock: number,
    radius: number,
) {
    const since = clock - hitsAt;
    const away = since < 0 ? (-since / flightLasts) * 2.4 : since * 0.9;
    const fall = since < 0 ? 0 : since ** 2 * 3.4;
    const turn = Math.max(since, 0) * 9;
    const opacity = 1 - between(since, fallLasts * 0.5, fallLasts);
    const axisLength = Math.hypot(axis.x, axis.y, axis.z);
    const spinAxis = {
        x: axis.x / axisLength,
        y: axis.y / axisLength,
        z: axis.z / axisLength,
    };
    const across = Math.hypot(from.x, from.y) || 1;
    const side = { x: -from.y / across, y: from.x / across, z: 0 };
    const up = {
        x: from.y * side.z - from.z * side.y,
        y: from.z * side.x - from.x * side.z,
        z: from.x * side.y - from.y * side.x,
    };
    const aim = ({ x, y, z }: Vector): Vector =>
        rotate(
            {
                x: side.x * x + up.x * y + from.x * z,
                y: side.y * x + up.y * y + from.y * z,
                z: side.z * x + up.z * y + from.z * z,
            },
            spinAxis,
            turn,
        );
    const place = (point: Vector): Vector => {
        const { x, y, z } = aim(point);

        return {
            x: (from.x * (1.01 + away) + x) * radius,
            y: (from.y * (1.01 + away) + y + fall) * radius,
            z: (from.z * (1.01 + away) + z) * radius,
        };
    };

    for (const [part, surface] of [
        [shaft, surfaces.wood],
        [tip, surfaces.iron],
    ] as const) {
        for (const { position, normal } of part) {
            pushVertex(
                vertices,
                place(position),
                aim(normal),
                0,
                opacity,
                surface,
            );
        }
    }

    for (const angle of [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3]) {
        const out = { x: Math.cos(angle), y: Math.sin(angle) };
        const normal = aim({ x: -out.y, y: out.x, z: 0 });

        for (const [distance, z] of [
            [0.012, 0.52],
            [0.055, 0.6],
            [0.012, 0.7],
            [0.055, 0.6],
            [0.055, 0.72],
            [0.012, 0.7],
        ] as const) {
            pushVertex(
                vertices,
                place({ x: out.x * distance, y: out.y * distance, z }),
                normal,
                0,
                opacity,
                surfaces.feather,
            );
        }
    }
}

function drawFlash(
    { context, width, height }: Scene,
    radius: number,
    strength: number,
) {
    if (strength < 0.01) {
        return;
    }

    const reach = Math.min(radius * 1.7, width / 2);
    const flash = context.createRadialGradient(0, 0, 0, 0, 0, reach);

    flash.addColorStop(0, `rgb(255 244 210 / ${strength * 0.9})`);
    flash.addColorStop(0.45, `rgb(${color} / ${strength * 0.4})`);
    flash.addColorStop(1, `rgb(${color} / 0)`);

    context.save();
    context.translate(width / 2, height / 2);
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = flash;
    context.fillRect(-width / 2, -height / 2, width, height);
    context.restore();
}
