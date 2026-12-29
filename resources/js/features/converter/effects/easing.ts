export const clamp = (value: number) => Math.min(Math.max(value, 0), 1);

/** How much of the part between two moments has passed, from 0 to 1. */
export const between = (value: number, from: number, to: number) =>
    clamp((value - from) / (to - from));

/** Starts and ends gently. */
export const ease = (t: number) => t * t * (3 - 2 * t);

export const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Shoots past 1 before it settles there. */
export const easeOutBack = (t: number) =>
    1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

/** A random number from 0 to 1 that is always the same for a given seed. */
export const random = (seed: number) => {
    const value = Math.sin(seed * 127.1) * 43758.5453;

    return value - Math.floor(value);
};
