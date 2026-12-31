import { random } from '../easing';
import type { Bite } from '../snack/bites';
import type { Rect } from '../types';

export type Pigeon = {
    /** Where its feet are while it eats. */
    x: number;
    y: number;
    isFlying: boolean;
    isFacingRight: boolean;
    tint: number;
    /** When it lands, in seconds. */
    landsAt: number;
    /** Where it pecks the photo, in CSS pixels of the photo. */
    bite: Bite;
};

const onGround = 8;
const inAir = 5;

/** Seats around the photo: most pigeons stand under it, some hover at its edges. */
export function planFlock(
    { width, rect }: { width: number; rect: Rect },
    size: number,
): Pigeon[] {
    const reach = Math.min(
        Math.max(rect.width * 0.94, size * 3.4),
        width - size * 0.9,
    );
    const middle = rect.x + rect.width / 2;
    const ground = rect.y + rect.height + 1;
    const radius = Math.min(
        size * 0.3,
        Math.min(rect.width, rect.height) * 0.3,
    );

    const seat = (
        index: number,
        x: number,
        y: number,
        isFlying: boolean,
        landsAt: number,
    ): Pigeon => {
        const isFacingRight = x < middle;
        const beak = {
            x: x + (isFacingRight ? 1 : -1) * size * 0.55,
            y: y - size * 0.42,
        };

        return {
            x,
            y,
            isFlying,
            isFacingRight,
            tint: [0, 0, 1, 0, 2][index % 5]!,
            landsAt,
            bite: {
                x: Math.min(Math.max(beak.x - rect.x, 0), rect.width),
                y: Math.min(Math.max(beak.y - rect.y, 0), rect.height),
                radius: radius * (0.8 + random(index) * 0.4),
            },
        };
    };

    // The first one comes alone and lands close to the middle.
    const order = [4, 1, 6, 3, 0, 7, 2, 5];
    const standing = order.slice(0, onGround).map((place, index) => {
        const offset = (place + 0.5) / onGround - 0.5;
        const landsAt = [0.95, 1.95, 2.15][index] ?? 2.2 + index * 0.09;

        return seat(
            index,
            middle + offset * reach,
            // Every other one stands a little further away.
            ground - (place % 2) * size * 0.09,
            false,
            landsAt,
        );
    });
    const hovering = Array.from({ length: inAir }, (_, index) => {
        const side = index % 2 === 0 ? -1 : 1;
        const x =
            index === inAir - 1
                ? middle + size * 0.3
                : middle +
                  side *
                      Math.min(
                          rect.width / 2 + size * 0.3,
                          width / 2 - size * 0.45,
                      );
        const height =
            index === inAir - 1 ? 0.94 : 0.42 + Math.floor(index / 2) * 0.36;

        return seat(
            onGround + index,
            x,
            Math.max(ground - rect.height * height, size * 1.05),
            true,
            2.5 + index * 0.13,
        );
    });

    return [...standing, ...hovering];
}
