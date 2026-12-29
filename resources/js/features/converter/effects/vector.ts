export type Vector = { x: number; y: number; z: number };

/** Turns a vector around an axis of length 1 (Rodrigues' formula). */
export function rotate(vector: Vector, axis: Vector, angle: number): Vector {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const along =
        (axis.x * vector.x + axis.y * vector.y + axis.z * vector.z) * (1 - cos);

    return {
        x:
            vector.x * cos +
            (axis.y * vector.z - axis.z * vector.y) * sin +
            axis.x * along,
        y:
            vector.y * cos +
            (axis.z * vector.x - axis.x * vector.z) * sin +
            axis.y * along,
        z:
            vector.z * cos +
            (axis.x * vector.y - axis.y * vector.x) * sin +
            axis.z * along,
    };
}
