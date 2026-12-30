import type { PhotoProgram } from '../PhotoProgram';
import { buildSkeleton } from './poses';
import type { Pose } from './poses';

export type Eyes = 'open' | 'squeezed' | 'happy';

export type Drawing = {
    pose: Pose;
    eyes: Eyes;
};

const eyeNumbers: Record<Eyes, number> = { open: 0, squeezed: 1, happy: 2 };

/** Tells the shader how the dog looks in this drawing. */
export function setDog(program: PhotoProgram, { pose, eyes }: Drawing) {
    const bones = buildSkeleton(pose);

    for (const [name, joints] of [
        ['uBody', bones.body],
        ['uLegs', bones.legs],
        ['uTail', bones.tail],
        ['uEars', bones.ears],
    ] as const) {
        joints.forEach((joint, index) =>
            program.setUniform(`${name}[${index}]`, ...joint),
        );
    }

    for (const [name, { x, y, z }] of [
        ['uHead', bones.head],
        ['uSide', bones.side],
        ['uTop', bones.top],
        ['uFront', bones.front],
    ] as const) {
        program.setUniform(name, x, y, z);
    }

    program.setUniform('uJaw', pose.jaw);
    program.setUniform('uTongue', pose.tongue);
    program.setUniform('uAnger', pose.anger);
    program.setUniform('uLook', pose.lookX, pose.lookY);
    program.setUniform('uEyes', eyeNumbers[eyes]);
}
