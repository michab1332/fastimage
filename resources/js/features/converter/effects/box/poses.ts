import { alongside, at, both } from '../figure/setAnimal';
import type { AnimalPose } from '../figure/setAnimal';

const calm = {
    headPitch: 0,
    headRoll: 0,
    bend: 0.03,
    lookX: 0,
    lookY: 0,
    pupil: 1,
    lid: 0.3,
    ears: 0,
    mouth: 0,
};

/** Facing the viewer, with the tail around its paws. */
export const sitting: AnimalPose = {
    ...calm,
    hips: at(0.02, 0.27, -0.06),
    chest: at(0, 0.42, 0),
    head: at(0, 0.72, 0.08),
    headYaw: 0,
    front: both(0.08, 0.045, 0.29),
    hind: both(0.25, 0.045, 0.2),
    tail: [at(0.18, 0.08, -0.12), at(0.4, 0.06, 0), at(0.38, 0.16, 0.18)],
};

const side = alongside(0.4);

/** One moment of a walk to the left; a whole stride goes from 0 to 1. */
export function walking(stride: number): AnimalPose {
    const step = (phase: number, x: number, z: number) => {
        const angle = (stride + phase) * Math.PI * 2;

        return side(
            x + Math.cos(angle) * 0.1,
            0.045 + Math.max(Math.sin(angle), 0) * 0.08,
            z,
        );
    };
    const bounce = Math.sin(stride * Math.PI * 4) * 0.015;

    return {
        ...calm,
        // The belly sways from side to side.
        hips: side(-0.2, 0.31 + bounce, 0),
        chest: side(0.12, 0.33 - bounce, 0),
        head: side(0.36, 0.56 + bounce, 0.03),
        headYaw: -0.85,
        front: [step(0, 0.2, -0.1), step(0.5, 0.17, 0.12)],
        hind: [step(0.55, -0.22, -0.11), step(0.05, -0.25, 0.13)],
        bend: 0,
        tail: [
            side(-0.42, 0.4),
            side(-0.54, 0.62),
            side(-0.5 + bounce * 4, 0.84),
        ],
    };
}

/** Ready to jump, with the bottom up. */
export function crouching(wiggle: number): AnimalPose {
    return {
        ...calm,
        hips: side(-0.2, 0.36, wiggle * 0.05),
        chest: side(0.1, 0.22, 0),
        head: side(0.32, 0.34, 0.03),
        headYaw: -0.8,
        front: [side(0.3, 0.045, -0.1), side(0.27, 0.045, 0.12)],
        hind: [side(-0.2, 0.045, -0.12), side(-0.23, 0.045, 0.14)],
        bend: 0,
        tail: [
            side(-0.4, 0.46),
            side(-0.55, 0.62, wiggle * 0.1),
            side(-0.6, 0.8, wiggle * 0.26),
        ],
        pupil: 1.5,
        lid: 0,
        lookX: -0.3,
        ears: 0.3,
    };
}

export const leaping: AnimalPose = {
    ...crouching(0),
    hips: side(-0.18, 0.4),
    chest: side(0.14, 0.46),
    head: side(0.36, 0.56, 0.03),
    front: [side(0.48, 0.42, -0.1), side(0.44, 0.36, 0.12)],
    hind: [side(-0.5, 0.24, -0.1), side(-0.46, 0.16, 0.12)],
    tail: [side(-0.4, 0.44), side(-0.56, 0.56), side(-0.74, 0.6)],
    mouth: 0.4,
};

/** Upside down in the box; only the bottom, the tail and the legs are out. */
export function stuck(kick: number, sway: number): AnimalPose {
    return {
        ...calm,
        hips: at(sway * 0.05, 0.27, 0),
        chest: at(0, -0.1, 0),
        head: at(0, -0.6, 0),
        headYaw: 0,
        front: both(0.1, -0.5, 0),
        hind: [
            at(-0.3 - Math.max(kick, 0) * 0.1, 0.5 + kick * 0.17, 0.16),
            at(0.3 + Math.max(-kick, 0) * 0.1, 0.5 - kick * 0.17, 0.16),
        ],
        bend: 0.12,
        tail: [
            at(sway * 0.05, 0.5, 0.08),
            at(sway * 0.16, 0.74, 0.08),
            at(-sway * 0.2, 0.96, 0.02),
        ],
    };
}

/** Settled in the box, with the chest and the head above it. */
export const settled: AnimalPose = {
    ...calm,
    hips: at(0, 0, 0),
    chest: at(0, 0.08, 0),
    head: at(0, 0.4, 0.08),
    headYaw: 0,
    front: both(0.1, -0.2, 0),
    hind: both(0.2, -0.3, 0),
    tail: [at(0.1, 0, -0.1), at(0.1, -0.2, -0.1), at(0.1, -0.3, -0.1)],
    lid: 0.45,
};
