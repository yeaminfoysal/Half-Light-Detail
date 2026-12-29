import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]); const out = process.argv[3];
const tex = doc.getRoot().listTextures(); const comps = [];
for (let i = 0; i < tex.length; i++) {
  const users = tex[i].listParents().filter(p => p.propertyType !== 'Root').map(p => p.getName?.() || p.propertyType);
  console.log(i, tex[i].getSize(), [...new Set(users)].join(' | '));
  const buf = await sharp(Buffer.from(tex[i].getImage())).flatten({ background: '#808' }).resize(300, 300, { fit: 'contain', background: '#444' }).png().toBuffer();
  comps.push({ input: buf, left: (i % 5) * 304, top: Math.floor(i / 5) * 304 });
}
await sharp({ create: { width: 1520, height: 912, channels: 3, background: '#222' } }).composite(comps).png().toFile(out);
