import { drawBar } from '../bar';
import { between, clamp, ease } from '../easing';
import vertex from '../mesh.vert.glsl?raw';
import { PhotoProgram } from '../PhotoProgram';
import type { ConversionEffect, Rect, Scene } from '../types';
import { rotate } from '../vector';
import type { Vector } from '../vector';
import fragment from './blocks.frag.glsl?raw';
import { drawPickaxe } from './pickaxe';

type Grid = { columns: number; rows: number };

type Block = {
    column: number;
    row: number;
    color: string;
    /** Which hit of the pickaxe breaks it, and how long after that. */
    hit: number;
    delay: number;
    /** Set once it is broken and lies about as a small cube. */
    drop: Drop | null;
};

type Drop = {
    position: Vector;
    velocity: Vector;
    /** Height above the bar at which it hovers. */
    hover: number;
    turn: number;
};

type Crumb = {
    x: number;
    y: number;
    velocityX: number;
    velocityY: number;
    size: number;
    color: string;
    age: number;
};

type Hit = { column: number; row: number; time: number };

const firstHit = 0.85;
const hitInterval = 0.36;
const hitCount = 6;
/** Size of a broken block compared to a whole one. */
const dropScale = 0.36;
const gravity = 1500;
const crumbLifetime = 0.7;

const spread = (range: number) => (Math.random() * 2 - 1) * range;

/**
 * The photo turns into a wall of blocks, which a pickaxe breaks. The blocks
 * hover above the bar until the result is ready, then the wall is built again.
 */
export class BlocksEffect implements ConversionEffect {
    readonly durations = { destroy: 3.3, hold: 0.7, rebuild: 2.6 };

    private readonly program = new PhotoProgram(
        { vertex, fragment },
        { antialias: true },
    );
    private grid: Grid = { columns: 1, rows: 1 };
    private blocks: Block[] = [];
    private hits: Hit[] = [];
    private crumbs: Crumb[] = [];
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

        const size = Math.max(Math.sqrt((rect.width * rect.height) / 90), 13);

        this.grid = {
            columns: Math.max(Math.round(rect.width / size), 1),
            rows: Math.max(Math.round(rect.height / size), 1),
        };
        this.hits = planHits(this.grid);
        this.blocks = createBlocks(this.grid, this.hits, photo);
    }

    update(scene: Scene, seconds: number) {
        const { rect, phase, elapsed, result } = scene;

        this.clock += seconds;

        if (result && !this.hasResult) {
            this.program.setResult(result, rect);
            this.hasResult = true;
        }

        for (const block of this.blocks) {
            const time = (this.hits[block.hit]?.time ?? 0) + block.delay;

            if (!block.drop && (phase !== 'destroy' || elapsed >= time)) {
                block.drop = this.breakBlock(block, scene);
            }

            if (block.drop && phase !== 'rebuild') {
                moveDrop(block.drop, rect, seconds);
            }
        }

        for (const crumb of this.crumbs) {
            crumb.age += seconds;
            crumb.velocityY += gravity * seconds;
            crumb.x += crumb.velocityX * seconds;
            crumb.y = Math.min(
                crumb.y + crumb.velocityY * seconds,
                rect.y + rect.height - crumb.size / 2,
            );
        }

        this.crumbs = this.crumbs.filter(({ age }) => age < crumbLifetime);
    }

    draw(scene: Scene) {
        const { context, width, height, rect, phase, elapsed, progress } =
            scene;
        const { program, grid } = this;
        const center = centerOf(rect);
        const blocky = blockiness(scene);

        drawBar(context, rect);

        program.prepare(width, height);
        program.gl.clear(program.gl.DEPTH_BUFFER_BIT);
        program.setUniform('uStage', width, height);
        program.setUniform('uCenter', center.x, center.y);
        program.setUniform('uCamera', Math.max(width, height) * 1.8);
        program.setUniform('uGrid', grid.columns, grid.rows);
        program.setUniform(
            'uMix',
            phase === 'rebuild' ? between(progress, 0, 0.12) : 0,
        );
        // Halves the detail step by step, from 128 pixels per block down to 8.
        program.setUniform(
            'uDetail',
            blocky > 0 ? 2 ** (7 - Math.round(clamp(blocky * 1.5) * 4)) : 0,
        );
        program.setUniform('uBlocky', blocky);
        program.drawTriangles(this.buildVertices(scene, blocky));
        context.drawImage(program.canvas, 0, 0, width, height);

        this.drawCrumbs(context);

        if (phase === 'destroy') {
            this.drawTool(scene, elapsed);
        }
    }

    dispose() {
        this.program.dispose();
    }

    private blockSize({ width, height }: Rect) {
        return {
            width: width / this.grid.columns,
            height: height / this.grid.rows,
        };
    }

    /** Where a block sits in the wall, from the middle of the photo. */
    private placeInWall({ column, row }: Block | Hit, rect: Rect): Vector {
        const size = this.blockSize(rect);

        return {
            x: (column + 0.5) * size.width - rect.width / 2,
            y: (row + 0.5) * size.height - rect.height / 2,
            z: 0,
        };
    }

    private breakBlock(block: Block, scene: Scene): Drop {
        const { rect } = scene;
        const size = Math.min(...Object.values(this.blockSize(rect)));
        const position = lean(this.placeInWall(block, rect), 1);
        const center = centerOf(rect);

        if (scene.phase === 'destroy') {
            for (let index = 0; index < 3; index++) {
                this.crumbs.push({
                    x: center.x + position.x + spread(size / 2),
                    y: center.y + position.y + spread(size / 2),
                    velocityX: spread(170),
                    velocityY: -80 - Math.random() * 200,
                    size: size * (0.08 + Math.random() * 0.12),
                    color: block.color,
                    age: 0,
                });
            }
        }

        return {
            position,
            velocity: {
                x: spread(150),
                y: -120 - Math.random() * 160,
                z: spread(80),
            },
            hover: size * dropScale * (1.2 + Math.random() * 1.2),
            turn: Math.random() * Math.PI * 2,
        };
    }

    private buildVertices(scene: Scene, blocky: number): number[] {
        const { rect, phase, elapsed, progress } = scene;
        const size = this.blockSize(rect);
        const depth = Math.min(size.width, size.height);
        const vertices: number[] = [];

        for (const [index, block] of this.blocks.entries()) {
            const { column, row, drop } = block;
            const place = this.placeInWall(block, rect);
            const cell = { column, row };
            let center = lean(place, blocky);
            let scale = 1;
            let spin = 0;
            let crack = 0;

            if (drop) {
                // The wall grows from the bottom, and every block flies in an arc.
                const order = 1 - index / this.blocks.length;
                const flown =
                    phase === 'rebuild'
                        ? ease(
                              between(
                                  progress,
                                  0.04 + order * 0.46,
                                  0.24 + order * 0.46,
                              ),
                          )
                        : 0;
                const bob =
                    Math.sin(this.clock * 3 + drop.turn) * drop.hover * 0.2;
                const away = 1 - flown;

                center = {
                    x: center.x + (drop.position.x - center.x) * away,
                    y:
                        center.y +
                        (drop.position.y + bob - center.y) * away -
                        Math.sin(flown * Math.PI) * rect.height * 0.08,
                    z: center.z + (drop.position.z - center.z) * away,
                };
                scale = dropScale + (1 - dropScale) * flown;
                spin = (drop.turn + this.clock * 2.2) * away;
            } else if (phase === 'destroy') {
                const time = (this.hits[block.hit]?.time ?? 0) + block.delay;

                crack = between(elapsed, time - 0.34, time);
            }

            addCube(vertices, {
                center,
                size: {
                    x: size.width * scale,
                    y: size.height * scale,
                    // A flat photo stands right at the front of its blocks.
                    z: depth * scale,
                },
                cell,
                grid: this.grid,
                crack,
                turn: (point) =>
                    lean(
                        rotate(point, { x: 0, y: 1, z: 0 }, spin),
                        spin === 0 ? blocky : 1,
                    ),
                offset: (depth / 2) * (drop ? 0 : 1),
            });
        }

        return vertices;
    }

    private drawTool({ context, rect }: Scene, elapsed: number) {
        const { hits } = this;
        const last = hits.at(-1);

        if (!last) {
            return;
        }

        const position = (elapsed - firstHit) / hitInterval;
        const next =
            clamp(Math.ceil(position) / (hitCount - 1)) * (hitCount - 1);
        const target = hits[next] ?? last;
        const previous = hits[Math.max(next - 1, 0)] ?? target;
        // From one hit to the next: draws back while moving, then strikes.
        const step = clamp(position - next + 1);
        const travelled = ease(between(step, 0, 0.6));
        const raised =
            step < 0.65
                ? ease(clamp(step / 0.5))
                : 1 - between(step, 0.65, 1) ** 2;
        const center = centerOf(rect);
        const from = lean(this.placeInWall(previous, rect), 1);
        const to = lean(this.placeInWall(target, rect), 1);
        const leaving = between(elapsed, last.time + 0.12, last.time + 0.45);

        context.save();
        context.globalAlpha =
            between(elapsed, firstHit - 0.4, firstHit - 0.2) * (1 - leaving);
        drawPickaxe(
            context,
            {
                x: center.x + from.x + (to.x - from.x) * travelled,
                y: center.y + from.y + (to.y - from.y) * travelled,
            },
            clamp(Math.max(rect.width, rect.height) / 520) * 170,
            position > hitCount - 1 ? leaving * 0.4 : raised,
            to.x < 0,
        );
        context.restore();
    }

    private drawCrumbs(context: CanvasRenderingContext2D) {
        context.save();

        for (const { x, y, size, color, age } of this.crumbs) {
            context.globalAlpha = Math.min((1 - age / crumbLifetime) * 2, 1);
            context.fillStyle = color;
            context.fillRect(x - size / 2, y - size / 2, size, size);
        }

        context.restore();
    }
}

function centerOf(rect: Rect) {
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

/** 0 for a plain photo, 1 for a wall of blocks. */
function blockiness({ phase, elapsed, progress }: Scene): number {
    switch (phase) {
        case 'destroy':
            return ease(clamp(elapsed / 0.6));
        case 'hold':
            return 1;
        case 'rebuild':
            return 1 - ease(between(progress, 0.74, 1));
    }
}

/** Turns the wall a little, so that the sides of its blocks can be seen. */
function lean(point: Vector, amount: number): Vector {
    return rotate(
        rotate(point, { x: 0, y: 1, z: 0 }, amount * 0.42),
        { x: 1, y: 0, z: 0 },
        amount * -0.2,
    );
}

/** Spreads the hits over the photo, from one side to the other. */
function planHits({ columns, rows }: Grid): Hit[] {
    const isWide = columns >= rows;

    return Array.from({ length: hitCount }, (_, index) => {
        const along = (index + 0.5) / hitCount;
        const across = index % 2 === 0 ? 0.28 : 0.72;

        return {
            column: Math.floor((isWide ? along : across) * columns),
            row: Math.floor((isWide ? across : along) * rows),
            time: firstHit + index * hitInterval,
        };
    });
}

function createBlocks(grid: Grid, hits: Hit[], photo: ImageBitmap): Block[] {
    const colors = averageColors(photo, grid);
    const reach = Math.hypot(grid.columns, grid.rows);

    return colors.map((color, index) => {
        const column = index % grid.columns;
        const row = Math.floor(index / grid.columns);
        const distances = hits.map((hit) =>
            Math.hypot(hit.column - column, hit.row - row),
        );
        const nearest = Math.min(...distances);

        return {
            column,
            row,
            color,
            hit: distances.indexOf(nearest),
            delay: (nearest / reach) * 0.5,
            drop: null,
        };
    });
}

function averageColors(photo: ImageBitmap, { columns, rows }: Grid): string[] {
    const canvas = document.createElement('canvas');

    canvas.width = columns;
    canvas.height = rows;

    const context = canvas.getContext('2d');

    context?.drawImage(photo, 0, 0, columns, rows);

    const pixels = context?.getImageData(0, 0, columns, rows).data;

    return Array.from({ length: columns * rows }, (_, index) => {
        const [red = 0, green = 0, blue = 0, alpha = 0] =
            pixels?.subarray(index * 4, index * 4 + 4) ?? [];

        return `rgb(${red} ${green} ${blue} / ${alpha / 255})`;
    });
}

function moveDrop(drop: Drop, rect: Rect, seconds: number) {
    const { position, velocity } = drop;
    const ground = rect.height / 2 - drop.hover;
    const edge = rect.width / 2;

    velocity.y += gravity * seconds;
    position.x = Math.min(
        Math.max(position.x + velocity.x * seconds, -edge),
        edge,
    );
    position.y += velocity.y * seconds;
    position.z += velocity.z * seconds;

    if (position.y > ground) {
        position.y = ground;
        velocity.y *= -0.35;
        velocity.x *= 0.5;
        velocity.z *= 0.5;
    }
}

type Cube = {
    center: Vector;
    size: Vector;
    cell: { column: number; row: number };
    grid: Grid;
    crack: number;
    /** Turns the cube around its own middle. */
    turn: (point: Vector) => Vector;
    /** How far the cube is moved back from the front of the wall. */
    offset: number;
};

/** The normal of each side, and the directions in which its picture runs. */
const sides: [Vector, Vector, Vector][] = [
    [
        { x: 0, y: 0, z: 1 },
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 1, z: 0 },
    ],
    [
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 0, z: -1 },
        { x: 0, y: 1, z: 0 },
    ],
    [
        { x: -1, y: 0, z: 0 },
        { x: 0, y: 0, z: 1 },
        { x: 0, y: 1, z: 0 },
    ],
    [
        { x: 0, y: -1, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 0, z: 1 },
    ],
    [
        { x: 0, y: 1, z: 0 },
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 0, z: -1 },
    ],
    [
        { x: 0, y: 0, z: -1 },
        { x: -1, y: 0, z: 0 },
        { x: 0, y: 1, z: 0 },
    ],
];

function addCube(vertices: number[], cube: Cube) {
    const { center, size, cell, grid, crack, turn, offset } = cube;

    for (const [side, right, down] of sides) {
        const normal = turn(side);

        for (const [u, v] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
            [1, 1],
            [0, 1],
        ] as const) {
            const across = u - 0.5;
            const along = v - 0.5;
            const corner = turn({
                x: (side.x / 2 + right.x * across + down.x * along) * size.x,
                y: (side.y / 2 + right.y * across + down.y * along) * size.y,
                z:
                    (side.z / 2 + right.z * across + down.z * along) * size.z -
                    offset,
            });

            vertices.push(
                center.x + corner.x,
                center.y + corner.y,
                center.z + corner.z,
                normal.x,
                normal.y,
                normal.z,
                // Stays inside the block, or its edges take pixels of the next one.
                (cell.column + 0.002 + u * 0.996) / grid.columns,
                (cell.row + 0.002 + v * 0.996) / grid.rows,
                crack,
            );
        }
    }
}
