export type Spring = { value: number; velocity: number; target: number };

export type SpringConfig = { stiffness: number; damping: number };

export function createSpring(value = 0): Spring {
    return { value, velocity: 0, target: value };
}

export function stepSpring(
    spring: Spring,
    { stiffness, damping }: SpringConfig,
    seconds: number,
) {
    const force = (spring.target - spring.value) * stiffness;

    spring.velocity += (force - spring.velocity * damping) * seconds;
    spring.value += spring.velocity * seconds;
}
