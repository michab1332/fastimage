import type { PhotoProgram } from '../PhotoProgram';
import { rotate } from '../vector';
import type { Vector } from '../vector';

type Pair = [left: Vector, right: Vector];

/** Lengths are in heights of the animal: x goes right, y up, z to the viewer. */
export type AnimalPose = {
    hips: Vector;
    chest: Vector;
    head: Vector;
    /** 0 when it looks at the viewer, below 0 when it looks to the left. */
    headYaw: number;
    headPitch: number;
    headRoll: number;
    front: Pair;
    hind: Pair;
    /** How far the knees and the elbows stick out. */
    bend: number;
    tail: [root: Vector, middle: Vector, tip: Vector];
    lookX: number;
    lookY: number;
    pupil: number;
    lid: number;
    ears: number;
    mouth: number;
};

/** What stays the same in every pose. */
export type Build = { hips: number; chest: number; tail: number };

export const at = (x: number, y: number, z = 0): Vector => ({ x, y, z });

/** The same place on the left and on the right. */
export const both = (x: number, y: number, z = 0): Pair => [
    at(-x, y, z),
    at(x, y, z),
];

/**
 * For an animal seen from the side: `forward` goes to the left of the stage,
 * and `turn` says how much the animal turns to the viewer.
 */
export const alongside =
    (turn: number) =>
    (forward: number, y: number, side = 0): Vector => ({
        x: -forward * Math.cos(turn) + side * Math.sin(turn),
        y,
        z: forward * Math.sin(turn) + side * Math.cos(turn),
    });

export const setAnimal =
    (build: Build) => (program: PhotoProgram, pose: AnimalPose) => {
        const { hips, chest, head, tail } = pose;
        const set = (name: string, { x, y, z }: Vector, ...rest: number[]) =>
            program.setUniform(name, x, y, z, ...rest);

        set('uBody[0]', hips, build.hips);
        set('uBody[1]', chest, build.chest);
        set('uHead', head);

        const pitch = Math.cos(pose.headPitch);
        const front = {
            x: Math.sin(pose.headYaw) * pitch,
            y: Math.sin(pose.headPitch),
            z: Math.cos(pose.headYaw) * pitch,
        };
        const level = {
            x: Math.cos(pose.headYaw),
            y: 0,
            z: -Math.sin(pose.headYaw),
        };
        const upright = {
            x: level.z * -front.y,
            y: level.x * front.z - level.z * front.x,
            z: level.x * -front.y,
        };

        set('uFront', front);
        set('uSide', rotate(level, front, pose.headRoll));
        set('uTop', rotate(upright, front, pose.headRoll));

        for (const [index, paw] of [...pose.front, ...pose.hind].entries()) {
            const body = index < 2 ? chest : hips;
            const side = index % 2 === 0 ? -1 : 1;

            set(`uPaws[${index}]`, paw);
            set(`uKnees[${index}]`, {
                x: (body.x + paw.x) / 2 + side * pose.bend,
                y: (body.y + paw.y) / 2,
                z: (body.z + paw.z) / 2 + 0.02,
            });
        }

        for (const [index, joint] of tail.entries()) {
            set(`uTail[${index}]`, joint, build.tail * (1 - index * 0.12));
        }

        program.setUniform('uLook', pose.lookX, pose.lookY);
        program.setUniform('uPupil', pose.pupil);
        program.setUniform('uLid', pose.lid);
        program.setUniform('uEars', pose.ears);
        program.setUniform('uMouth', pose.mouth);
    };
