// node tools/phone-car.mjs   Makes the lighter copy of the car that phones download, from public/models/car.glb.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { statSync } from 'node:fs';
import { dequantize, meshopt, prune, simplifyPrimitive, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/models/car.glb');
doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
// Fine leather and carpet grain is invisible at phone size, and dropping it saves a set of tangents.
for (const m of doc.getRoot().listMaterials()) if (/^(Mechanical|Panel Sides|Disc base|Floormat|Interior 1)/.test(m.getName())) m.setNormalTexture(null);
await doc.transform(dequantize(), prune({ keepAttributes: false, keepLeaves: true }), weld());
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const name = p.getMaterial()?.getName() ?? '';
  // Paint and glass mirror the ceiling lights, so any lost shape shows as a wobble or a torn seam. They stay as they are.
  if (p.getIndices().getCount() < 1200 || /^(Glass|Paint|Headlight)/.test(name)) continue;
  simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: /Wiper/.test(mesh.getName()) ? 0.2 : 0.4, error: 0.003, lockBorder: true });
}
// Not level 'high': it stores normals in 8 bits whatever is asked for, and the windshield shows it.
await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 80 }), prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeNormal: 14, quantizePosition: 15 }));
const out = 'public/models/car-phone.glb';
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(out, doc);
let tris = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) tris += p.getIndices().getCount() / 3;
console.log(out, (statSync(out).size / 1024) | 0, 'KB', tris | 0, 'triangles');
