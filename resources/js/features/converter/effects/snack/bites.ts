type Size = { width: number; height: number };

export type Bite = { x: number; y: number; radius: number };

/** The shader has room for this many. */
const most = 16;
/** The rest is left for the last gulp. */
const eatenPart = 0.5;

/** Bites in the order they are taken, row by row from the top edge. */
export function planBites({ width, height }: Size, reach: number): Bite[] {
    const radius = Math.min(reach, height * 0.4);
    const columns = Math.max(Math.round(width / (radius * 1.5)), 1);
    const rows = Math.max(
        Math.floor((height * eatenPart) / (radius * 0.95)),
        1,
    );
    const bites: Bite[] = [];

    for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
            // There and back again, like eating corn on the cob.
            const place = row % 2 === 0 ? column : columns - 1 - column;

            bites.push({
                x: ((place + 0.5) / columns) * width,
                y: radius * (0.3 + row * 0.95),
                radius,
            });
        }
    }

    return bites.slice(0, most);
}
