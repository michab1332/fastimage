export type Cell = { column: number; row: number };

/**
 * A closed route through every cell of a grid: right and left along the rows
 * on the way down, then back up the first column. Needs an even number of
 * rows and at least two columns.
 */
export function planRoute(columns: number, rows: number): Cell[] {
    const route: Cell[] = [];

    for (let row = 0; row < rows; row++) {
        for (let step = 1; step < columns; step++) {
            route.push({ column: row % 2 === 0 ? step : columns - step, row });
        }
    }

    for (let row = rows - 1; row >= 0; row--) {
        route.push({ column: 0, row });
    }

    return route;
}
