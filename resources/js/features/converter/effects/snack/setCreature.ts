import type { PhotoProgram } from '../PhotoProgram';
import type { Vector } from '../vector';

/** Lengths are in heights of the creature: x goes right, y up, z to the viewer. */
export type Pose = {
    rise: number;
    squash: number;
    lean: number;
    yaw: number;
    lookX: number;
    lookY: number;
    pupil: number;
    lid: number;
    open: number;
    smile: number;
    cheeks: [left: number, right: number];
    sway: number;
    hands: [left: Vector, right: Vector];
    feet: [left: Vector, right: Vector];
};

export const mirrored = (
    x: number,
    y: number,
    z: number,
): [left: Vector, right: Vector] => [
    { x: -x, y, z },
    { x, y, z },
];

export const standing: Pose = {
    rise: 0.08,
    squash: 1,
    lean: 0,
    yaw: 0,
    lookX: 0,
    lookY: 0,
    pupil: 1,
    lid: 0.12,
    open: 0,
    smile: 1,
    cheeks: [0, 0],
    sway: 0,
    hands: mirrored(0.42, 0.28, 0.08),
    feet: mirrored(0.15, 0, 0.02),
};

/** The middle of the mouth above the ground. */
export const mouthHeight = ({ rise, squash }: Pose) => rise + 0.5 * squash;

/** Tells the shader how the creature looks in this drawing. */
export function setCreature(program: PhotoProgram, pose: Pose) {
    program.setUniform('uRise', pose.rise);
    program.setUniform('uSquash', pose.squash);
    program.setUniform('uLean', pose.lean);
    program.setUniform('uYaw', pose.yaw);
    program.setUniform('uLook', pose.lookX, pose.lookY);
    program.setUniform('uPupil', pose.pupil);
    program.setUniform('uLid', pose.lid);
    program.setUniform('uOpen', pose.open);
    program.setUniform('uSmile', pose.smile);
    program.setUniform('uCheeks', ...pose.cheeks);
    program.setUniform('uSway', pose.sway);

    for (const [index, { x, y, z }] of pose.hands.entries()) {
        program.setUniform(`uHands[${index}]`, x, y, z);
    }

    for (const [index, { x, y, z }] of pose.feet.entries()) {
        program.setUniform(`uFeet[${index}]`, x, y, z);
    }
}
