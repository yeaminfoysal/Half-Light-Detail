import {
  BackSide, BoxGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry,
  ShaderMaterial, Vector3, type Texture, type WebGLRenderer,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/** What the paint reflects: the bay under its honeycomb ceiling, before and after the room lights come on. */
export function createRooms(renderer: WebGLRenderer, size: number) {
  // One generator for both, so its shaders are only prepared once.
  const pmrem = new PMREMGenerator(renderer);
  const bake = (lit: boolean) => {
    const scene = furnish(lit);
    const { texture } = pmrem.fromScene(scene, 0, 0.1, 50, { size, position: new Vector3(0, 0.6, 0) });
    return { scene, texture };
  };
  const dark = bake(false), light = bake(true);
  pmrem.dispose();
  for (const { scene } of [dark, light]) scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return { dark: dark.texture, light: light.texture };
}

function furnish(lit: boolean): Scene {
  const scene = new Scene();
  const tube = (w: number, h: number, pos: [number, number, number], target: [number, number, number], level: number, tint = 0xffffff) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(level), side: DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...target);
    scene.add(m);
  };
  const room = new Mesh(new SphereGeometry(20, 32, 16), new ShaderMaterial({
    side: BackSide,
    uniforms: { lit: { value: lit } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec3 p; uniform bool lit; void main(){
      float y = normalize(p).y;
      vec3 c = mix(vec3(.010,.014,.013), vec3(.030,.040,.037), smoothstep(-.1,.7,y));
      if (lit) c = mix(vec3(.50,.52,.51), vec3(.30,.33,.32), smoothstep(-.05,.5,y));
      gl_FragColor = vec4(c, 1.); }`,
  }));
  scene.add(room);

  // Honeycomb LED ceiling, the light most detailing studios are lit by. Worn paint smears it, finished paint draws every edge.
  const R = 1.05;
  const bars: [Vector3, Vector3][] = [];
  const seen = new Set<string>();
  for (let q = -4; q <= 4; q++) for (let r = -5; r <= 5; r++) {
    const cx = R * Math.sqrt(3) * (q + r / 2), cz = R * 1.5 * r;
    if (Math.abs(cx) > 4.6 || Math.abs(cz) > 6.4) continue;
    for (let k = 0; k < 6; k++) {
      const at = (i: number) => new Vector3(cx + R * Math.sin((i * Math.PI) / 3), 3.5, cz + R * Math.cos((i * Math.PI) / 3));
      const u = at(k), v = at(k + 1), id = `${((u.x + v.x) * 50).toFixed(0)},${((u.z + v.z) * 50).toFixed(0)}`;
      if (!seen.has(id)) { seen.add(id); bars.push([u, v]); }
    }
  }
  const led = new MeshBasicMaterial({ color: new Color(0xf4fffb).multiplyScalar(lit ? 11 : 6.5) });
  for (const [u, v] of bars) {
    const m = new Mesh(new BoxGeometry(0.085, 0.02, u.distanceTo(v) * 0.9), led);
    m.position.copy(u).add(v).multiplyScalar(0.5);
    m.lookAt(v);
    scene.add(m);
  }

  tube(8, 0.5, [-7, 1.3, 0], [0, 0.6, 0], 2.6, 0xdff5ec);
  tube(8, 0.5, [7, 1.3, 0], [0, 0.6, 0], 2.2, 0xdff5ec);
  tube(5, 0.3, [0, 2.6, -8], [0, 0.6, 0], 3.2, 0xeafff6);
  tube(3.4, 0.22, [0, 2.4, 8], [0, 0.6, 0], 1.6);
  tube(10, 1.1, [-2, 0.75, 9], [0, 0.6, 0], 0.75, 0xdff5ec);
  tube(9, 0.7, [-8, 0.45, 5], [0, 0.4, 0], 0.9, 0xdff5ec);

  return scene;
}

const floorVertex = /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vUvP;
varying vec3 vW;
void main() {
  vUvP = textureMatrix * vec4(position, 1.0);
  vW = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const floorFragment = /* glsl */ `
uniform vec3 color;
uniform sampler2D tDiffuse;
uniform float uLevel;
uniform float uMirror;
uniform float uLit;
uniform vec3 uLampPos;
uniform float uLamp;
varying vec4 vUvP;
varying vec3 vW;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

void main() {
  vec2 uv = vUvP.xy / vUvP.w;
  float patchy = noise(vW.xz * 1.7) * 0.6 + noise(vW.xz * 6.0) * 0.4;
  float body = box(vW.xz, vec2(0.98, 2.28), 0.5);
  vec4 refl = vec4(0.0);
  if (uMirror > 0.0) {
    float blur = mix(0.0025, 0.013, smoothstep(-0.2, 1.4, body)) * (0.7 + patchy * 0.6);
    float a = hash(gl_FragCoord.xy) * 6.2831;
    for (int i = 0; i < 16; i++) {
      float r = sqrt((float(i) + 0.5) / 16.0) * blur;
      float t = a + float(i) * 2.39996;
      refl += min(texture2D(tDiffuse, uv + vec2(cos(t), sin(t) * 1.6) * r), vec4(0.9));
    }
    refl /= 16.0;
  }
  float away = length(vW.xz * vec2(0.75, 0.55));
  float shine = exp(-away * away * 0.10);
  float contact = smoothstep(-0.05, 0.75, body);
  vec3 page = linearToOutputTexel(vec4(color, 1.0)).rgb;

  vec3 ground = vec3(0.014, 0.020, 0.018) * (0.75 + patchy * 0.5) * shine * uLevel;
  float lampD = distance(vW, uLampPos);
  ground += vec3(0.06, 0.055, 0.045) * uLamp / (1.0 + lampD * lampD * 9.0);
  vec3 c = ground * contact + refl.rgb * uMirror * (0.34 + 0.22 * patchy) * mix(0.55, 1.0, contact);
  c += (hash(gl_FragCoord.xy + 3.0) - 0.5) / 500.0;
  gl_FragColor = vec4(max(c, 0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // The page background is not tone mapped, so add it back in display space and the horizon disappears.
  vec3 night = gl_FragColor.rgb + page * mix(0.25, 1.0, contact);

  gl_FragColor = vec4(refl.rgb / max(refl.a, 0.001), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float near = exp(-max(body, 0.0) * 1.9);
  vec3 day = page * (1.0 - 0.62 * smoothstep(0.25, -0.3, body) - 0.20 * near);
  day = mix(day, gl_FragColor.rgb, clamp(refl.a, 0.0, 1.0) * uMirror * 0.24 * exp(-max(body, 0.0) * 0.8));
  gl_FragColor = vec4(mix(night, day, uLit), 1.0);
}`;

export function createFloor(background: Color, mirror: boolean, width: number, height: number) {
  const geometry = new PlaneGeometry(60, 60);
  const uniforms = {
    color: { value: background }, tDiffuse: { value: null as Texture | null }, textureMatrix: { value: null },
    uLevel: { value: 1 }, uLit: { value: 0 }, uMirror: { value: mirror ? 1 : 0 }, uLampPos: { value: new Vector3() }, uLamp: { value: 0 },
  };
  let mesh: Mesh;
  if (mirror) {
    const r = new Reflector(geometry, {
      textureWidth: Math.round(width * 0.4), textureHeight: Math.round(height * 0.4), multisample: 0,
      shader: { name: 'BayFloor', uniforms, vertexShader: floorVertex, fragmentShader: floorFragment },
    });
    (r.material as ShaderMaterial).uniforms.color.value = background;
    mesh = r;
  } else {
    mesh = new Mesh(geometry, new ShaderMaterial({ uniforms, vertexShader: floorVertex.replace('textureMatrix * vec4(position, 1.0)', 'vec4(0.0,0.0,0.0,1.0)').replace('uniform mat4 textureMatrix;', ''), fragmentShader: floorFragment }));
  }
  mesh.rotation.x = -Math.PI / 2;
  mesh.updateMatrixWorld();
  return { mesh, uniforms: (mesh.material as ShaderMaterial).uniforms };
}
