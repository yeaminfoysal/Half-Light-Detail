import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const d = await io.read('public/models/car.glb');
for (const n of d.getRoot().listNodes()) { const m = n.getMesh(); if (!m) continue; for (const p of m.listPrimitives()) if (/Paint/.test(p.getMaterial()?.getName())) { const mat = p.getMaterial(); const c = mat.getOcclusionTextureInfo()?.getTexCoord(); const a = p.getAttribute('TEXCOORD_' + c); const lo = [], hi = []; a?.getMinNormalized(lo); a?.getMaxNormalized(hi); console.log(n.getName(), 'parent:' + n.getParentNode()?.getName(), 'ao uv', c, p.listSemantics().join(','), lo.map(v => v.toFixed(2)), hi.map(v => v.toFixed(2))); } }
