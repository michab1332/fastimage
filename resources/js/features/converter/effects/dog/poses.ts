import { rotate } from '../vector';
import type { Vector } from '../vector';

/**
 * Lengths are in heights of the dog: x goes forward, y goes up from the ground.
 * Angles are in radians.
 */
export type Pose = {
    hipsX: number;
    hipsY: number;
    chestX: number;
    chestY: number;
    headX: number;
    headY: number;
    /** Paws on the far and on the near side. */
    frontFarX: number;
    frontFarY: number;
    frontNearX: number;
    frontNearY: number;
    hindFarX: number;
    hindFarY: number;
    hindNearX: number;
    hindNearY: number;
    /** How much the body and the head turn towards the viewer. */
    yaw: number;
    headYaw: number;
    headPitch: number;
    headRoll: number;
    jaw: number;
    tongue: number;
    /** From -1 for hanging ears to 1 for ears that fly up. */
    ears: number;
    tail: number;
    /** How far the brows come down. */
    anger: number;
    lookX: number;
    lookY: number;
};

const standing: Pose = {
    hipsX: -0.2,
    hipsY: 0.33,
    chestX: 0.14,
    chestY: 0.36,
    headX: 0.29,
    headY: 0.69,
    frontFarX: 0.2,
    frontFarY: 0,
    frontNearX: 0.14,
    frontNearY: 0,
    hindFarX: -0.2,
    hindFarY: 0,
    hindNearX: -0.27,
    hindNearY: 0,
    yaw: 0.55,
    headYaw: 0.95,
    headPitch: 0,
    headRoll: 0,
    jaw: 0.6,
    tongue: 1,
    ears: -0.6,
    tail: 0,
    anger: 0,
    lookX: 0,
    lookY: 0,
};

export const poses = {
    standing,
    crouching: {
        ...standing,
        hipsX: -0.24,
        hipsY: 0.38,
        chestX: 0.06,
        chestY: 0.24,
        headX: 0.2,
        headY: 0.5,
        frontFarX: 0.26,
        frontNearX: 0.2,
        headYaw: 0.5,
        headPitch: 0.12,
        jaw: 0.1,
        tongue: 0,
        ears: 0.2,
        anger: 0.7,
        lookX: 0.6,
    },
    leaping: {
        ...standing,
        hipsX: -0.28,
        hipsY: 0.42,
        chestX: 0.12,
        chestY: 0.52,
        headX: 0.34,
        headY: 0.78,
        frontFarX: 0.5,
        frontFarY: 0.36,
        frontNearX: 0.42,
        frontNearY: 0.3,
        hindFarX: -0.62,
        hindFarY: 0.16,
        hindNearX: -0.58,
        hindNearY: 0.08,
        headYaw: 0.5,
        jaw: 1,
        tongue: 0,
        ears: 1,
        anger: 0.6,
        lookX: 0.6,
    },
    tugging: {
        ...standing,
        hipsX: -0.24,
        hipsY: 0.38,
        chestX: 0.07,
        chestY: 0.27,
        headX: 0.28,
        headY: 0.5,
        frontFarX: 0.36,
        frontNearX: 0.28,
        hindFarX: -0.18,
        hindNearX: -0.27,
        headYaw: 0.4,
        headPitch: 0.1,
        jaw: 0.28,
        tongue: 0,
        ears: -0.1,
        anger: 1,
        lookX: 0.6,
    },
    /** Hanging back with all its weight. */
    pulling: {
        ...standing,
        hipsX: -0.33,
        hipsY: 0.24,
        chestX: -0.04,
        chestY: 0.33,
        headX: 0.2,
        headY: 0.6,
        frontFarX: 0.42,
        frontNearX: 0.33,
        hindFarX: 0.02,
        hindNearX: -0.08,
        headYaw: 0.35,
        headPitch: 0.3,
        jaw: 0.28,
        tongue: 0,
        ears: 0.6,
        anger: 1,
        lookX: 0.6,
    },
    sitting: {
        ...standing,
        hipsX: -0.16,
        hipsY: 0.19,
        chestX: 0.04,
        chestY: 0.4,
        headX: 0.11,
        headY: 0.76,
        frontFarX: 0.17,
        frontNearX: 0.1,
        hindFarX: 0.1,
        hindNearX: 0.02,
        yaw: 0.8,
        headYaw: 1.1,
    },
    tumbling: {
        ...standing,
        hipsX: -0.12,
        hipsY: 0.2,
        chestX: -0.18,
        chestY: 0.46,
        headX: -0.2,
        headY: 0.8,
        frontFarX: 0.24,
        frontFarY: 0.5,
        frontNearX: 0.18,
        frontNearY: 0.42,
        hindFarX: 0.34,
        hindFarY: 0.24,
        hindNearX: 0.28,
        hindNearY: 0.14,
        headPitch: 0.45,
        headYaw: 0.8,
        jaw: 1,
        tongue: 0.5,
        ears: 1,
    },
} satisfies Record<string, Pose>;

export function blendPoses(from: Pose, to: Pose, t: number): Pose {
    const blended = { ...from };

    for (const key of Object.keys(from) as (keyof Pose)[]) {
        blended[key] = from[key] + (to[key] - from[key]) * t;
    }

    return blended;
}

/** One moment of a gallop; a whole stride goes from 0 to 1. */
export function gallop(stride: number): Pose {
    const step = (phase: number) => {
        const angle = (stride + phase) * Math.PI * 2;

        return {
            x: Math.cos(angle) * 0.27,
            y: Math.max(Math.sin(angle), 0) * 0.2,
        };
    };
    const [frontFar, frontNear, hindFar, hindNear] = [
        step(0),
        step(0.12),
        step(0.5),
        step(0.62),
    ];
    const bounce = Math.sin(stride * Math.PI * 2);

    return {
        ...poses.standing,
        hipsY: 0.38 - bounce * 0.05,
        chestY: 0.4 + bounce * 0.06,
        headY: 0.72 + bounce * 0.05,
        headX: 0.31,
        frontFarX: 0.2 + frontFar.x,
        frontFarY: frontFar.y,
        frontNearX: 0.16 + frontNear.x,
        frontNearY: frontNear.y,
        hindFarX: -0.2 + hindFar.x,
        hindFarY: hindFar.y,
        hindNearX: -0.24 + hindNear.x,
        hindNearY: hindNear.y,
        yaw: 0.35,
        headYaw: 0.7,
        jaw: 0.8,
        ears: -bounce * 0.9,
        tail: bounce,
    };
}

type Joint = [x: number, y: number, z: number, radius: number];

/** Everything the shader has to know; x goes right, y up and z to the viewer. */
export type Skeleton = {
    body: Joint[];
    legs: Joint[];
    tail: Joint[];
    ears: Joint[];
    head: Vector;
    /** Directions to the side, to the top and to the front of the head. */
    side: Vector;
    top: Vector;
    front: Vector;
    mouth: Vector;
};

export function buildSkeleton(pose: Pose): Skeleton {
    const { yaw } = pose;
    const at = (x: number, y: number, z: number): Vector => ({
        x: -x * Math.cos(yaw) + z * Math.sin(yaw),
        y,
        z: x * Math.sin(yaw) + z * Math.cos(yaw),
    });
    const joint = ({ x, y, z }: Vector, radius: number): Joint => [
        x,
        y,
        z,
        radius,
    ];

    const pitch = Math.cos(pose.headPitch);
    const front = {
        x: -Math.cos(pose.headYaw) * pitch,
        y: Math.sin(pose.headPitch),
        z: Math.sin(pose.headYaw) * pitch,
    };
    const level = {
        x: Math.sin(pose.headYaw),
        y: 0,
        z: Math.cos(pose.headYaw),
    };
    const upright = {
        x: level.z * front.y,
        y: level.x * front.z - level.z * front.x,
        z: -level.x * front.y,
    };
    const side = rotate(level, front, pose.headRoll);
    const top = rotate(upright, front, pose.headRoll);
    const head = at(pose.headX, pose.headY, 0);
    const onHead = (x: number, y: number, z: number): Vector => ({
        x: head.x + side.x * x + top.x * y + front.x * z,
        y: head.y + side.y * x + top.y * y + front.y * z,
        z: head.z + side.z * x + top.z * y + front.z * z,
    });

    const leg = (
        hipX: number,
        hipY: number,
        z: number,
        pawX: number,
        pawY: number,
        bend: number,
    ): Joint[] => [
        joint(at(hipX, hipY, z), 0.075),
        joint(
            at((hipX + pawX) / 2 + bend, (hipY + pawY) / 2 + 0.03, z * 1.15),
            0.052,
        ),
        joint(at(pawX, pawY + 0.05, z * 1.2), 0.05),
    ];
    const tailTop = at(pose.hipsX - 0.17, pose.hipsY + 0.08, 0);

    return {
        body: [
            joint(at(pose.hipsX, pose.hipsY, 0), 0.165),
            joint(at(pose.chestX, pose.chestY, 0), 0.18),
            joint(onHead(0, -0.14, -0.05), 0.115),
        ],
        legs: [
            ...leg(
                pose.chestX + 0.05,
                pose.chestY - 0.06,
                -0.1,
                pose.frontFarX,
                pose.frontFarY,
                -0.03,
            ),
            ...leg(
                pose.chestX + 0.03,
                pose.chestY - 0.06,
                0.1,
                pose.frontNearX,
                pose.frontNearY,
                -0.03,
            ),
            ...leg(
                pose.hipsX,
                pose.hipsY - 0.04,
                -0.1,
                pose.hindFarX,
                pose.hindFarY,
                0.05,
            ),
            ...leg(
                pose.hipsX,
                pose.hipsY - 0.04,
                0.1,
                pose.hindNearX,
                pose.hindNearY,
                0.05,
            ),
        ],
        tail: [
            joint(tailTop, 0.045),
            joint(
                at(pose.hipsX - 0.28, pose.hipsY + 0.19, pose.tail * 0.07),
                0.042,
            ),
            joint(
                at(pose.hipsX - 0.29, pose.hipsY + 0.34, pose.tail * 0.2),
                0.026,
            ),
        ],
        ears: [-1, 1].flatMap((ear) => [
            joint(onHead(ear * 0.17, 0.15, -0.03), 0.05),
            joint(onHead(ear * 0.31, 0.13 + pose.ears * 0.12, -0.03), 0.068),
            joint(
                onHead(
                    ear * (0.35 + Math.abs(pose.ears) * 0.03),
                    -0.02 + pose.ears * 0.25,
                    0,
                ),
                0.078,
            ),
        ]),
        head,
        side,
        top,
        front,
        mouth: onHead(0, -0.12, 0.2),
    };
}
