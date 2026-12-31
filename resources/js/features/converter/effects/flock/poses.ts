import { alongside } from '../figure/setAnimal';
import type { AnimalPose } from '../figure/setAnimal';

const side = alongside(0.35);

const standing: AnimalPose = {
    hips: side(-0.1, 0.33),
    chest: side(0.07, 0.4),
    head: side(0.17, 0.72, 0.02),
    headYaw: -1,
    headPitch: 0,
    headRoll: 0,
    // Folded wings.
    front: [side(-0.36, 0.33, -0.14), side(-0.34, 0.31, 0.17)],
    hind: [side(0.04, 0.01, -0.08), side(-0.01, 0.01, 0.09)],
    bend: 0,
    tail: [side(-0.22, 0.3), side(-0.38, 0.27), side(-0.48, 0.24)],
    lookX: 0,
    lookY: 0,
    pupil: 1,
    lid: 0.1,
    ears: 0,
    mouth: 0,
};

const flying: AnimalPose = {
    ...standing,
    head: side(0.28, 0.66, 0.02),
    hind: [side(-0.14, 0.14, -0.07), side(-0.18, 0.13, 0.08)],
    lid: 0,
};

const staring: AnimalPose = {
    ...standing,
    headYaw: 0,
    lookX: 1,
    lid: 0,
    pupil: 0.8,
};

const wingsUp: AnimalPose['front'] = [
    side(-0.16, 0.98, -0.42),
    side(-0.2, 0.96, 0.4),
];
const wingsDown: AnimalPose['front'] = [
    side(0, 0.12, -0.5),
    side(-0.05, 0.08, 0.5),
];

export const poses = {
    standing,
    /** The head goes forward before the rest of the pigeon does. */
    bobbing: { ...standing, head: side(0.3, 0.7, 0.02) },
    pecking: {
        ...standing,
        chest: side(0.12, 0.36),
        head: side(0.42, 0.46, 0.03),
        headYaw: -1.25,
        headPitch: -0.25,
        tail: [side(-0.22, 0.34), side(-0.37, 0.38), side(-0.47, 0.42)],
    },
    flyingUp: { ...flying, front: wingsUp },
    flyingDown: { ...flying, front: wingsDown },
    staring,
    tilting: { ...staring, headRoll: 0.55 },
    blinking: { ...staring, headRoll: 0.55, lid: 1 },
    hoveringUp: { ...staring, front: wingsUp, hind: flying.hind },
    hoveringDown: { ...staring, front: wingsDown, hind: flying.hind },
} satisfies Record<string, AnimalPose>;

export type PoseName = keyof typeof poses;
