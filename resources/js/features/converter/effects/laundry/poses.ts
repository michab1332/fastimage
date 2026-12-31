import { alongside, at, both } from '../figure/setAnimal';
import type { AnimalPose } from '../figure/setAnimal';

export const standing: AnimalPose = {
    hips: at(0, 0.29, 0),
    chest: at(0, 0.48, 0),
    head: at(0, 0.77, 0.06),
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    front: both(0.27, 0.34, 0.1),
    hind: both(0.13, 0.045, 0.06),
    bend: 0.06,
    tail: [at(0.12, 0.2, -0.14), at(0.38, 0.22, -0.12), at(0.5, 0.46, -0.08)],
    lookX: 0,
    lookY: 0,
    pupil: 1,
    lid: 0.1,
    ears: 0,
    mouth: 0,
};

const side = alongside(0.45);

/** Runs to the left on two legs, with the paws up under the tub. */
export function carrying(stride: number): AnimalPose {
    const foot = (phase: number, z: number) => {
        const angle = (stride + phase) * Math.PI * 2;

        return side(
            Math.cos(angle) * 0.18,
            0.045 + Math.max(Math.sin(angle), 0) * 0.13,
            z,
        );
    };
    const bounce = Math.abs(Math.sin(stride * Math.PI * 2)) * 0.04;

    return {
        ...standing,
        hips: side(-0.03, 0.29 + bounce),
        chest: side(0.04, 0.47 + bounce),
        head: side(0.1, 0.75 + bounce, 0.04),
        headYaw: -0.75,
        front: both(0.29, 1.02, 0.08),
        hind: [foot(0, -0.09), foot(0.5, 0.1)],
        tail: [
            side(-0.18, 0.24),
            side(-0.42, 0.3 - bounce),
            side(-0.6, 0.42 + bounce * 3),
        ],
        mouth: 0.3,
    };
}

/** Rubs the photo against the tub with all its weight. */
export function scrubbing(isUp: boolean, isLeft: boolean): AnimalPose {
    const shift = isLeft ? -0.05 : 0.05;

    return {
        ...standing,
        chest: at(shift, isUp ? 0.52 : 0.46, 0.06),
        head: at(shift * 1.6, isUp ? 0.83 : 0.74, 0.14),
        headPitch: isUp ? 0 : -0.25,
        headRoll: isLeft ? 0.16 : -0.16,
        lookY: -0.6,
        lid: 0.3,
        ears: isUp ? 0.1 : 0.7,
        mouth: isUp ? 0 : 0.35,
        tail: [
            at(0.12, 0.2, -0.14),
            at(0.38, isUp ? 0.3 : 0.16, -0.12),
            at(0.52, isUp ? 0.58 : 0.32, -0.08),
        ],
    };
}

export const straining: AnimalPose = {
    ...standing,
    lid: 1,
    ears: 0.8,
    mouth: 0.5,
    headPitch: 0.1,
};

/** Wipes its forehead: a job well done. */
export const proud: AnimalPose = {
    ...standing,
    chest: at(0, 0.5, 0),
    headRoll: -0.14,
    headPitch: 0.12,
    front: [at(-0.27, 0.36, 0.06), at(0.15, 0.92, 0.24)],
    lid: 0.45,
    mouth: 0.35,
};
