import { describe, expect, it } from 'vite-plus/test';
import { planRoute } from './planRoute';

describe('planRoute', () => {
    it.each([
        [2, 2],
        [2, 14],
        [9, 8],
        [16, 2],
    ])('goes once through every cell of a %i by %i grid', (columns, rows) => {
        const route = planRoute(columns, rows);
        const visited = new Set(
            route.map(({ column, row }) => `${column},${row}`),
        );

        expect(route).toHaveLength(columns * rows);
        expect(visited.size).toBe(columns * rows);

        for (const [index, cell] of route.entries()) {
            const next = route[(index + 1) % route.length] ?? cell;

            expect(
                Math.abs(next.column - cell.column) +
                    Math.abs(next.row - cell.row),
            ).toBe(1);
        }
    });
});
