// node tools/fonts.mjs   Cuts both typefaces down to the characters, weights and widths this page uses.
import subset from 'subset-font'; import { readFileSync, writeFileSync } from 'node:fs';
const range = (a, b) => String.fromCodePoint(...Array.from({ length: b - a + 1 }, (_, i) => a + i));
const text = range(0x20, 0x7e) + range(0xa0, 0xff) + '\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac\u2122';
const at = (p) => readFileSync(`node_modules/@fontsource-variable/${p}`);
for (const [name, file, variationAxes] of [
  ['bricolage', 'bricolage-grotesque/files/bricolage-grotesque-latin-standard-normal.woff2', { wght: { min: 650, max: 750, default: 700 }, wdth: { min: 88, max: 92, default: 90 } }],
  ['instrument', 'instrument-sans/files/instrument-sans-latin-wght-normal.woff2', { wght: { min: 400, max: 700, default: 400 } }],
]) {
  const from = at(file), to = await subset(from, text, { targetFormat: 'woff2', variationAxes });
  writeFileSync(`src/fonts/${name}.woff2`, to); console.log(name, (from.length / 1024) | 0, '->', (to.length / 1024) | 0, 'KB');
}
