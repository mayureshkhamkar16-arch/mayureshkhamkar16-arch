// Flattens the wordmark + signature glyph outlines (Poppins) to polylines at size 100,
// so the film can trace each letter's outline with the pen and then fill it.
// Run: node logo-build/tools/glyphs.mjs  ->  logo-build/assets/glyphs.json
import fs from 'node:fs';
import opentype from 'opentype.js';

const F = (w) => { const b = fs.readFileSync(`node_modules/@fontsource/poppins/files/poppins-latin-${w}-normal.woff`); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const SEG = 14;

function flatten(cmds) {
  const out = []; let cur = null, last = [0, 0];
  const push = (p) => { cur.push(p); last = p; };
  for (const c of cmds) {
    if (c.type === 'M') { cur = []; out.push(cur); push([c.x, c.y]); }
    else if (c.type === 'L') push([c.x, c.y]);
    else if (c.type === 'Q') { const [x0, y0] = last; for (let i = 1; i <= SEG; i++) { const t = i / SEG, m = 1 - t; push([m * m * x0 + 2 * m * t * c.x1 + t * t * c.x, m * m * y0 + 2 * m * t * c.y1 + t * t * c.y]); } }
    else if (c.type === 'C') { const [x0, y0] = last; for (let i = 1; i <= SEG; i++) { const t = i / SEG, m = 1 - t; push([m ** 3 * x0 + 3 * m * m * t * c.x1 + 3 * m * t * t * c.x2 + t ** 3 * c.x, m ** 3 * y0 + 3 * m * m * t * c.y1 + 3 * m * t * t * c.y2 + t ** 3 * c.y]); } }
    else if (c.type === 'Z') { if (cur && cur.length) cur.push(cur[0].slice()); }
  }
  return out.filter((c) => c.length > 2).map((c) => c.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]));
}

// runs: [[text, weight, colorKey], ...] laid out on one baseline with kerning
function line(runs, size = 100) {
  const glyphs = []; let x = 0;
  for (const [str, w, color] of runs) {
    const font = F(w);
    font.forEachGlyph(str, x, 0, size, { kerning: true }, (g, gx) => {
      const contours = flatten(g.getPath(gx, 0, size).commands);
      if (contours.length) glyphs.push({ ch: String.fromCharCode(g.unicode || 32), color, contours });
    });
    x += font.getAdvanceWidth(str, size, { kerning: true });
  }
  const xs = glyphs.flatMap((g) => g.contours.flat().map((p) => p[0]));
  const ys = glyphs.flatMap((g) => g.contours.flat().map((p) => p[1]));
  return { width: x, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], glyphs };
}

const out = {
  word: line([['one-for-', 700, 'ink'], ['all', 700, 'accent']]),
  sig: line([['Skill by ', 500, 'ink'], ['Mayuresh', 700, 'accent']]),
};
fs.writeFileSync('logo-build/assets/glyphs.json', JSON.stringify(out));
console.log('word', out.word.glyphs.length, out.word.box, 'sig', out.sig.glyphs.length, out.sig.box);
