// Prints the car's node tree with positions, for finding hinges.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read('public/models/car.glb');
const walk = (n, d) => { const m = n.getMesh(); console.log(' '.repeat(d * 2) + n.getName(), n.getWorldTranslation().map(v => v.toFixed(2)).join(','), m ? m.listPrimitives().map(p => p.getMaterial()?.getName()).join('|') : ''); n.listChildren().forEach(c => walk(c, d + 1)); };
doc.getRoot().listScenes()[0].listChildren().forEach(n => walk(n, 0));
