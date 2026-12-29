// Strips third-party logos and unused paint variants from Khronos CarConcept (CC BY 4.0), then compresses it.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplifyPrimitive, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, dst] = process.argv.slice(2);
const doc = await io.read(src);
const root = doc.getRoot();
const names = { '': 'Trim' };
root.listExtensionsUsed().filter(e => /variants|transmission|iridescence/.test(e.extensionName)).forEach(e => e.dispose());
for (const n of root.listNodes()) if (n.getName() === 'License Plate') n.dispose();
for (const m of root.listMaterials()) {
  if (names[m.getName()]) m.setName(names[m.getName()]);
  const n = m.getName();
  if (/^Tireside/.test(n)) { m.setBaseColorTexture(null).setNormalTexture(null).setBaseColorFactor([0.012, 0.012, 0.012, 1]).setRoughnessFactor(0.72); }
  if (/^Paint/.test(n)) { m.setNormalTexture(null); m.listExtensions().forEach(e => m.setExtension(e.extensionName, null)); }
}
await doc.transform(prune(), dedup(), weld());
// Small, dense parts that never fill the screen.
const thin = { BodyWindshieldWipers: 0.12, WheelFrontLRim: 0.6, WheelFrontRRim: 0.6, WheelRearLRim: 0.5, WheelRearRRim: 0.5, WheelFrontLBrakePad: 0.35, WheelFrontRBrakePad: 0.35, WheelRearLBrakePad: 0.35, WheelRearRBrakePad: 0.35, InteriorSeatsFrame1: 0.5, InteriorCage: 0.6 };
const seen = new Set();
for (const node of root.listNodes()) {
  const ratio = thin[node.getName()], mesh = node.getMesh();
  if (!ratio || !mesh || seen.has(mesh)) continue;
  seen.add(mesh);
  for (const p of mesh.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.004 });
}
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }),
  prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeNormal: 14, quantizePosition: 15 }),
);
await io.write(dst, doc);
let tris = 0; root.listNodes().forEach(n => n.getMesh()?.listPrimitives().forEach(p => tris += p.getIndices().getCount() / 3));
console.log('triangles', tris);
