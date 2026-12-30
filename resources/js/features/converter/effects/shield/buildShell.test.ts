import { expect, it } from 'vite-plus/test';
import { buildShell } from './buildShell';

it('covers a ball with hexagons and 12 pentagons', () => {
    const plates = buildShell(3);
    const pentagons = plates.filter(({ corners }) => corners.length === 5);
    const hexagons = plates.filter(({ corners }) => corners.length === 6);

    expect(plates).toHaveLength(92);
    expect(pentagons).toHaveLength(12);
    expect(hexagons).toHaveLength(80);
});
