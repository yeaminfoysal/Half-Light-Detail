import { BackSide, Color, Euler, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, type Group, type Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import { createPaint, type PaintUniforms } from './paint';

/** Only these parts are drawn into the blurred floor reflection. */
export const MIRROR_LAYER = 1;

export interface Car {
  root: Group;
  /** Surfaces the visitor can inspect and polish. */
  painted: Mesh[];
  uvAttribute: 'uv' | 'uv1';
  headlight: MeshStandardMaterial | undefined;
  /** 0 shut, 1 swung out and up. */
  setDoor: (open: number) => void;
}

export async function loadCar(url: string, uniforms: PaintUniforms): Promise<Car> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  const painted: Mesh[] = [];
  const cache = new Map<string, MeshStandardMaterial>();
  let ao: Texture | null = null;

  const glass = new MeshPhysicalMaterial({
    color: '#050807', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.62, envMapIntensity: 0.7, depthWrite: false,
  });

  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const src = o.material as MeshStandardMaterial;
    const name = src.name;
    if (src.aoMap && /^Paint/.test(name)) ao = src.aoMap;
    if (/^(Paint|Glass|Tire|Headlight)/.test(name)) o.layers.enable(MIRROR_LAYER);
    if (name === 'Glass') { o.material = glass; o.renderOrder = 2; return; }
    if (!cache.has(name)) {
      let mat = src;
      if (/^Paint 1/.test(name)) mat = createPaint(src.aoMap, uniforms, '#0c5a42');
      else if (/^Paint 2/.test(name)) mat = createPaint(src.aoMap, uniforms, '#050807', true);
      else if (/^Interior 3/.test(name)) { mat.color = new Color('#9a5f34'); mat.roughness = 0.5; }
      else if (/^Interior [12]|Panel Sides/.test(name)) { mat.color = new Color('#141311'); mat.roughness = 0.62; }
      else if (/^Brake$/.test(name)) { mat.color = new Color('#b88a22'); mat.metalness = 0.35; mat.roughness = 0.4; }
      else if (/^Rim1/.test(name)) { mat.color = new Color('#1c201f'); mat.metalness = 0.9; mat.roughness = 0.34; }
      else if (/^Rim2/.test(name)) { mat.color = new Color('#c9cfcc'); mat.roughness = 0.16; }
      else if (/^Headlight/.test(name)) { mat.emissive = new Color('#e9f6ff'); mat.emissiveIntensity = 0; mat.toneMapped = false; }
      else if (/^(Brakelight|Signallight)/.test(name)) mat.emissiveIntensity = 0.15;
      mat.name = name;
      mat.dithering = true;
      cache.set(name, mat);
    }
    o.material = cache.get(name)!;
    if (/^Paint/.test(name)) {
      painted.push(o);
      o.geometry.boundsTree = new MeshBVH(o.geometry, { targetLeafSize: 12 });
      o.raycast = acceleratedRaycast;
    }
  });
  // Dark lining behind the panels, so shut lines read as shadow instead of sparkling.
  const lining = new MeshBasicMaterial({ color: '#030504', side: BackSide });
  for (const m of painted) {
    const back = new Mesh(m.geometry, lining);
    back.raycast = () => {};
    back.layers.enable(MIRROR_LAYER);
    m.add(back);
  }
  root.updateMatrixWorld(true);
  const uvAttribute = ao && (ao as Texture).channel === 1 ? 'uv1' : 'uv';

  // The door hinges at its front edge. Turn it in world space, since the model's own axes are not upright.
  const door = root.getObjectByName('BodyDoorRColor1');
  const rest = door?.quaternion.clone();
  const parent = door?.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
  const back = parent.clone().invert();
  const swing = new Quaternion(), turn = new Euler(0, 0, 0, 'YXZ');
  const setDoor = (open: number) => {
    if (!door || !rest) return;
    swing.setFromEuler(turn.set(open * 0.82, open * 0.62, 0));
    door.quaternion.copy(back).multiply(swing).multiply(parent).multiply(rest);
  };
  return { root, painted, uvAttribute, headlight: cache.get('Headlight'), setDoor };
}
