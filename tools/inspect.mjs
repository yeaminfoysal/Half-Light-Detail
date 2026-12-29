import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const r = doc.getRoot();
const walk = (n, d) => {
  const m = n.getMesh();
  const t = n.getTranslation().map(v => +v.toFixed(2));
  const info = m ? m.listPrimitives().map(p => `${(p.getIndices()?.getCount() ?? 0) / 3}t:${p.getMaterial()?.getName()}`).join(' ') : '';
  console.log(' '.repeat(d) + n.getName(), JSON.stringify(t), info);
  n.listChildren().forEach(c => walk(c, d + 1));
};
r.listScenes().forEach(s => s.listChildren().forEach(c => walk(c, 0)));
console.log('--- textures');
r.listTextures().forEach(t => console.log(t.getName() || t.getURI(), t.getMimeType(), t.getSize(), (t.getImage().byteLength / 1024 | 0) + 'KB'));
console.log('--- materials');
r.listMaterials().forEach(m => console.log(m.getName(), m.getBaseColorFactor().map(v => +v.toFixed(2)), 'tex:' + (m.getBaseColorTexture()?.getName() || '-'), 'em:' + (m.getEmissiveTexture()?.getName() || '-'), 'r' + m.getRoughnessFactor(), 'm' + m.getMetallicFactor(), m.getAlphaMode(), m.listExtensions().map(e => e.extensionName.replace('KHR_materials_', '')).join(',')));
console.log('--- anims', r.listAnimations().length);
