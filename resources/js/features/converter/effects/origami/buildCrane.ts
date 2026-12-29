import type { Vector } from '../vector';
import type { Facet } from './foldSheet';

type Corner = [x: number, y: number, z: number];

/** Fits the photo over the whole bird, seen from the side. */
const printed = ([x, y, z]: Corner) => ({
    x,
    y,
    z,
    u: 0.5 + x * 0.6,
    v: 0.62 + y * 0.7,
});

/**
 * A paper crane about 1.5 long, with its head to the left. `wingAngle` is how
 * high the wings are raised, in radians; `wingBend` turns their outer halves.
 */
export function buildCrane(wingAngle: number, wingBend: number): Facet[] {
    return [1, -1].flatMap((side) => [
        ...buildSide(side),
        ...buildWing(side, wingAngle, wingBend),
    ]);
}

function buildSide(side: number): Facet[] {
    const belly: Corner = [0, 0.3, 0];
    const chest: Corner = [-0.26, 0.05, 0];
    const rump: Corner = [0.26, 0.05, 0];
    const back: Corner = [0, -0.16, 0];
    const flank: Corner = [0, 0.05, 0.13 * side];
    const neck: Corner = [-0.12, 0.03, 0.07 * side];
    const tail: Corner = [0.12, 0.03, 0.07 * side];
    const crown: Corner = [-0.6, -0.56, 0];
    const throat: Corner = [-0.485, -0.41, 0.015 * side];
    const beak: Corner = [-0.83, -0.4, 0];
    const tailTip: Corner = [0.7, -0.56, 0];

    return [
        [belly, chest, flank],
        [belly, flank, rump],
        [back, flank, chest],
        [back, rump, flank],
        [belly, neck, crown],
        [chest, neck, crown],
        [crown, beak, throat],
        [belly, tail, tailTip],
        [rump, tail, tailTip],
    ].map((corners) =>
        faceTowards({ x: 0, y: 0, z: side }, corners as Corner[]),
    );
}

function buildWing(side: number, angle: number, bend: number): Facet[] {
    const rootLength = 0.46;
    const tipLength = 0.52;
    /** A corner that lies `along` the wing, counted from the body. */
    const at = (x: number, along: number, lift = 0): Corner => {
        const inner = Math.min(along, rootLength);
        const outer = along - inner;

        return [
            x,
            -Math.sin(angle) * inner -
                Math.sin(angle + bend) * outer -
                Math.cos(angle) * lift,
            (0.05 +
                Math.cos(angle) * inner +
                Math.cos(angle + bend) * outer -
                Math.sin(angle) * lift) *
                side,
        ];
    };
    const front = at(-0.17, 0);
    const rear = at(0.19, 0);
    const middle = at(0, 0, 0.05);
    const frontBend = at(-0.16, rootLength);
    const middleBend = at(0.02, rootLength, 0.04);
    const rearBend = at(0.2, rootLength);
    const tip = at(0.12, rootLength + tipLength);
    const up = {
        x: 0,
        y: -Math.cos(angle),
        z: -Math.sin(angle) * side,
    };

    return [
        [front, frontBend, middleBend],
        [front, middleBend, middle],
        [middle, middleBend, rearBend],
        [middle, rearBend, rear],
        [frontBend, tip, middleBend],
        [middleBend, tip, rearBend],
    ].map((corners) => faceTowards(up, corners as Corner[]));
}

/** Orders the corners so that the printed side looks in the given direction. */
function faceTowards(direction: Vector, corners: Corner[]): Facet {
    const facet = corners.map(printed);
    const { x, y, z } = normalOf(facet);
    const isAway = x * direction.x + y * direction.y + z * direction.z < 0;

    return isAway ? facet.reverse() : facet;
}

/** Points out of the printed side. */
export function normalOf(facet: Facet): Vector {
    const [a, b, c] = facet;

    if (!a || !b || !c) {
        return { x: 0, y: 0, z: 1 };
    }

    const first = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    const second = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
    const normal = {
        x: first.y * second.z - first.z * second.y,
        y: first.z * second.x - first.x * second.z,
        z: first.x * second.y - first.y * second.x,
    };
    const length = Math.hypot(normal.x, normal.y, normal.z) || 1;

    return {
        x: normal.x / length,
        y: normal.y / length,
        z: normal.z / length,
    };
}
