const symbols =
    'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789:=*+<>Z';
const glyph = { width: 24, height: 30 };

/** Glyphs in one row of the sheet, and also the number of its rows. */
export const sheetSize = 8;

/** Draws all the symbols on one image: their shape in red, their glow in blue. */
export function drawGlyphs(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');

    canvas.width = glyph.width * sheetSize;
    canvas.height = glyph.height * sheetSize;

    const context = canvas.getContext('2d');

    if (!context) {
        throw new Error('Canvas 2D is not available');
    }

    context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = 'lighter';
    context.font = `bold ${glyph.width * 0.86}px monospace`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';

    for (let index = 0; index < sheetSize ** 2; index++) {
        const x = (index % sheetSize) * glyph.width;
        const y = Math.floor(index / sheetSize) * glyph.height;

        context.save();
        context.beginPath();
        context.rect(x, y, glyph.width, glyph.height);
        context.clip();
        // Mirrored, so that they look foreign even to those who can read them.
        context.translate(x + glyph.width / 2, y + glyph.height / 2);
        context.scale(-1, 1);

        const symbol = symbols.charAt(index % symbols.length);

        context.shadowColor = '#00f';
        context.shadowBlur = 9;
        context.fillStyle = '#00f';
        context.fillText(symbol, 0, 1);
        context.shadowBlur = 0;
        context.fillStyle = '#f00';
        context.fillText(symbol, 0, 1);
        context.restore();
    }

    return canvas;
}
