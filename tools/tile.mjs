// node tools/tile.mjs <dir> <columns> <width> <name...>   Tiles captures into <dir>/cmp.png.
import sharp from 'sharp';
const [dir, cols, w, ...names] = process.argv.slice(2); let y = 0, row = 0; const c = [];
for (const [i, n] of names.entries()) {
  if (i % +cols === 0 && i) { y += row + 8; row = 0; }
  const b = await sharp(`${dir}/${n}.png`).resize(+w).toBuffer({ resolveWithObject: true }); row = Math.max(row, b.info.height); c.push({ input: b.data, left: (i % +cols) * (+w + 8), top: y });
}
await sharp({ create: { width: Math.min(+cols, names.length) * (+w + 8), height: y + row, channels: 3, background: '#777' } }).composite(c).png().toFile(`${dir}/cmp.png`);
