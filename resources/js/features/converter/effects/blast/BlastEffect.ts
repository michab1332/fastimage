import { drawBar } from '../bar';
import { drawDarkness } from '../darkness';
import { between, ease, easeOut, random } from '../easing';
import { castAt, SignCaster } from '../signs/SignCaster';
import { aimCamera, createMeshProgram, pushVertex } from '../solids';
import type { ConversionEffect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import fragment from './blast.frag.glsl?raw';
import { buildWall } from './buildWall';
import type { Block } from './buildWall';

/** In seconds. */
const flightLasts = 1.5;
const waveLasts = 0.22;
/** Parts of the last phase. */
const pulledFrom = 0.06;
const landedAt = 0.72;

const color = '150 210 255';

/** Corners of a box with the front on z = 0; each side goes around its outside. */
const sides = [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
    [5, 6, 7, 4],
] as const;

/**
 * A blast of air breaks the photo like a stone wall and blows the blocks into
 * the distance. A second one brings them back as the converted photo.
 */
export class BlastEffect implements ConversionEffect {
    readonly durations = { destroy: 3.1, hold: 1, rebuild: 2.3 };

    private readonly program = createMeshProgram(fragment);
    private readonly caster = new SignCaster({
        glyph: 'blast',
        color,
        bends: [0.2, 0.75, 0.2, 0.2, 0.85],
    });
    private blocks: Block[] = [];
    /** Size of the photo when it broke; the stage may be resized later. */
    private size = { width: 1, height: 1 };
    private clock = 0;
    private hasResult = false;

    start({ photo, rect }: Scene) {
        this.program.setPhoto(photo, rect);
        this.size = { width: rect.width, height: rect.height };
        this.blocks = buildWall(rect.width, rect.height);
    }

    update({ result, rect }: Scene, seconds: number) {
        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, elapsed, progress } =
            scene;
        const { program } = this;
        const isRebuilding = phase === 'rebuild';
        const camera = Math.max(rect.width, rect.height) * 2.2;
        const sinceLanding = (progress - landedAt) * this.durations.rebuild;
        const vertices: number[] = [];

        drawDarkness(
            scene,
            isRebuilding
                ? 1 - ease(between(progress, 0.7, 1))
                : ease(between(this.clock, 0, 0.6)),
            '10 16 24',
        );
        this.drawDust(scene, camera);

        aimCamera(program, scene, camera);
        program.setUniform(
            'uBroken',
            isRebuilding
                ? 1 - between(progress, landedAt, 0.9)
                : between(this.clock, castAt, castAt + 0.3),
        );
        program.setUniform(
            'uConverted',
            isRebuilding ? between(progress, 0.02, 0.2) : 0,
        );
        program.setUniform(
            'uSeams',
            isRebuilding && sinceLanding > -0.1
                ? Math.exp(-Math.max(sinceLanding, 0) * 7)
                : 0,
        );
        this.addBlocks(vertices, scene);
        program.drawTriangles(vertices);

        const shake =
            isRebuilding && sinceLanding > 0
                ? Math.exp(-sinceLanding * 8) *
                  Math.sin(sinceLanding * 55) *
                  5 *
                  (1 - between(progress, 0.9, 1))
                : 0;

        context.save();
        context.translate(0, shake);
        drawBar(context, rect);
        context.drawImage(program.canvas, 0, 0, width, height);
        context.restore();

        if (isRebuilding) {
            drawRings(scene, camera, 1 - between(progress, 0, 0.5));
        } else {
            drawRings(
                scene,
                camera,
                between(this.clock, castAt, castAt + 0.85),
            );
        }

        if (phase === 'destroy') {
            this.caster.draw(scene, elapsed);
        }
    }

    dispose() {
        this.program.dispose();
        this.caster.dispose();
    }

    /** How far a block is on its way: 0 in the wall, about 1 in the distance. */
    private away(block: Block, { phase, progress }: Scene): number {
        const distance =
            Math.hypot(block.x, block.y) /
            Math.hypot(this.size.width / 2, this.size.height / 2);

        if (phase === 'rebuild') {
            const end =
                landedAt - (1 - distance) * 0.12 - random(block.seed) * 0.08;

            // It is pulled faster and faster until it hits the wall.
            return 1 - between(progress, pulledFrom, end) ** 2.6;
        }

        const startsAt = castAt + 0.04 + distance * waveLasts;

        return easeOut(between(this.clock, startsAt, startsAt + flightLasts));
    }

    private addBlocks(vertices: number[], scene: Scene) {
        const { width, height } = this.size;
        const scale = scene.rect.width / width;
        const depth = (Math.sqrt(width * height) / 6) * 0.6;

        for (const block of this.blocks) {
            const { flight, axis, angle, seed, isRubble } = block;
            const away = this.away(block, scene);

            if (isRubble && away === 0) {
                continue;
            }

            const drift = Math.sin(this.clock * 1.1 + seed) * 0.5 * away;
            const turn = angle * away + drift;
            const dent = this.dentAt(block, scene) * depth * (1 - away);
            const middle = {
                x: block.x + flight.x * away,
                y: block.y + flight.y * away + drift * depth * 0.8,
                z: flight.z * away - dent,
            };
            const spin = (point: Vector) =>
                turn === 0 ? point : rotate(point, axis, turn);
            const thickness = isRubble ? block.width : depth;
            const grown = isRubble ? Math.min(away * 5, 1) : 1;
            const corners = cornersOf(block, thickness, away);
            const placed = corners.map((corner): Vector => {
                const { x, y, z } = spin({
                    x: corner.x * grown,
                    y: corner.y * grown,
                    z: (corner.z + thickness / 2) * grown,
                });

                return {
                    x: (middle.x + x) * scale,
                    y: (middle.y + y) * scale,
                    z: (middle.z + z - thickness / 2) * scale,
                };
            });
            const front = spin({ x: 0, y: 0, z: 1 });

            for (const index of [0, 1, 2, 0, 2, 3]) {
                const corner = corners[index]!;

                pushVertex(
                    vertices,
                    placed[index]!,
                    front,
                    (block.x + corner.x) / width + 0.5,
                    (block.y + corner.y) / height + 0.5,
                    isRubble ? 1 + seed : 0,
                );
            }

            if (away === 0) {
                continue;
            }

            for (const side of sides) {
                const [a, b, , d] = side.map((index) => corners[index]!);
                const normal = spin(facing(a!, b!, d!));

                for (const step of [0, 1, 2, 0, 2, 3]) {
                    const corner = corners[side[step]!]!;

                    pushVertex(
                        vertices,
                        placed[side[step]!]!,
                        normal,
                        corner.x + corner.z,
                        corner.y - corner.z * 0.6,
                        1 + seed,
                    );
                }
            }
        }
    }

    /** The wall gives way in the middle before it breaks. */
    private dentAt({ x, y }: Block, { phase }: Scene): number {
        if (phase === 'rebuild') {
            return 0;
        }

        const distance =
            Math.hypot(x, y) / Math.min(this.size.width, this.size.height);

        return (
            easeOut(between(this.clock, castAt - 0.02, castAt + 0.2)) *
            Math.exp(-((distance * 2.4) ** 2)) *
            0.7
        );
    }

    /** Grey clouds spread behind the blocks. */
    private drawDust(
        { context, width, height, phase, progress }: Scene,
        camera: number,
    ) {
        const since = this.clock - castAt - 0.1;
        const strength =
            phase === 'rebuild'
                ? 1 - between(progress, 0.2, landedAt)
                : between(since, 0, 0.5);

        if (strength === 0) {
            return;
        }

        const reach = Math.min(width, height);
        const spreading = easeOut(between(since, 0, 2.4));

        context.save();
        context.translate(width / 2, height / 2);

        for (let cloud = 0; cloud < 16; cloud++) {
            const angle = random(cloud) * Math.PI * 2 + this.clock * 0.05;
            const distance =
                reach * (0.04 + random(cloud + 0.3) * 0.2) * spreading;
            const radius =
                camera * 0.03 +
                reach * (0.1 + random(cloud + 0.6) * 0.1) * spreading;
            const x = Math.cos(angle) * distance * Math.min(width / reach, 1.5);
            const y = Math.sin(angle) * distance * 0.8;
            const shade = context.createRadialGradient(x, y, 0, x, y, radius);

            shade.addColorStop(0, `rgb(150 162 176 / ${strength * 0.17})`);
            shade.addColorStop(1, 'rgb(150 162 176 / 0)');
            context.fillStyle = shade;
            context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
        }

        context.restore();
    }
}

/** The back of a broken block is a little smaller and uneven. */
function cornersOf(
    { width, height, seed }: Block,
    depth: number,
    away: number,
): Vector[] {
    const flat = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
    ] as const;

    return [
        ...flat.map(([x, y]) => ({
            x: (x * width) / 2,
            y: (y * height) / 2,
            z: 0,
        })),
        ...flat.map(([x, y], index) => {
            const chipped =
                1 - random(seed + index) * 0.3 * Math.min(away * 4, 1);

            return {
                x: ((x * width) / 2) * chipped,
                y: ((y * height) / 2) * chipped,
                z: -depth * (0.8 + random(seed + index + 0.5) * 0.4),
            };
        }),
    ];
}

function facing(a: Vector, b: Vector, d: Vector): Vector {
    const first = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const second = { x: d.x - a.x, y: d.y - a.y, z: d.z - a.z };
    const normal = {
        x: second.y * first.z - second.z * first.y,
        y: second.z * first.x - second.x * first.z,
        z: second.x * first.y - second.y * first.x,
    };
    const length = Math.hypot(normal.x, normal.y, normal.z) || 1;

    return {
        x: normal.x / length,
        y: normal.y / length,
        z: normal.z / length,
    };
}

/** Rings of pressed air and streaks of wind rush into the distance. */
function drawRings(
    { context, width, height }: Scene,
    camera: number,
    progress: number,
) {
    if (progress <= 0 || progress >= 1) {
        return;
    }

    const reach = Math.min(width, height) * 0.5;

    context.save();
    context.translate(width / 2, height / 2);
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';

    for (let ring = 0; ring < 5; ring++) {
        const time = between(progress, ring * 0.13, 0.42 + ring * 0.13);
        const depth = 1 + easeOut(time) * 3;
        const radius =
            (reach * Math.min(time * 5, 1) * (1 + time * 0.4)) / depth;
        const alpha = Math.sin(time * Math.PI) ** 0.7 * 0.34;

        if (alpha <= 0) {
            continue;
        }

        const band = radius * 0.17;
        const shade = context.createRadialGradient(
            0,
            0,
            Math.max(radius - band, 0),
            0,
            0,
            radius,
        );

        shade.addColorStop(0, `rgb(${color} / 0)`);
        shade.addColorStop(0.85, `rgb(${color} / ${alpha})`);
        shade.addColorStop(1, `rgb(${color} / 0)`);
        context.fillStyle = shade;
        context.beginPath();
        context.arc(0, 0, radius, 0, Math.PI * 2);
        context.fill();
    }

    for (let streak = 0; streak < 46; streak++) {
        const time = between(
            progress,
            random(streak) * 0.45,
            0.4 + random(streak) * 0.55,
        );

        if (time <= 0 || time >= 1) {
            continue;
        }

        const angle = random(streak + 0.3) * Math.PI * 2;
        const distance = reach * (0.35 + random(streak + 0.6) * 1.1);
        const at = (position: number) => {
            const depth = 0.8 + position * 3.2;

            return {
                x: (Math.cos(angle) * distance * 1.2) / depth,
                y: (Math.sin(angle) * distance) / depth,
            };
        };
        const from = at(Math.max(time - 0.13, 0));
        const to = at(time);

        context.strokeStyle = `rgb(225 240 255 / ${Math.sin(time * Math.PI) * 0.55})`;
        context.lineWidth = Math.max((camera / 500) * (1 - time) * 1.6, 0.6);
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
    }

    context.restore();
}
