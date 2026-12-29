import {
  BackSide, BoxGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, SphereGeometry,
  ShaderMaterial, Vector3, type Texture, type WebGLRenderer,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Look } from './looks';

/** The room the paint reflects. Built from a look, never seen directly. */
export function createRoom(renderer: WebGLRenderer, room: Look['room']): Texture {
  const scene = new Scene();
  scene.add(new Mesh(new SphereGeometry(20, 48, 24), new ShaderMaterial({
    side: BackSide,
    uniforms: { ground: { value: new Color(room.ground) }, horizon: { value: new Color(room.horizon) }, top: { value: new Color(room.top) }, level: { value: room.level } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: /* glsl */ `varying vec3 p; uniform vec3 ground, horizon, top; uniform float level; void main(){
      float y = normalize(p).y;
      vec3 c = y < 0. ? mix(horizon * .55, ground * .6, smoothstep(0., -.25, y)) : mix(horizon, top, smoothstep(0., .62, y));
      gl_FragColor = vec4(c * level, 1.); }`,
  })));
  for (const [x, level, tint] of room.tubes) {
    const m = new Mesh(new BoxGeometry(0.17, 0.02, 9), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(level) }));
    m.position.set(x, 3.4, 0);
    scene.add(m);
  }
  for (const [x, y, z, w, h, level, tint] of room.panels) {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(level), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0.6, 0);
    scene.add(m);
  }
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0, 0.1, 50, { size: 512, position: new Vector3(0, 0.6, 0) }).texture;
  pmrem.dispose();
  scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshBasicMaterial).dispose(); } });
  return env;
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

// The floor is only a contact shadow and a reflection, laid over whatever the page paints behind the canvas.
const floorFragment = /* glsl */ `
uniform vec3 color;
uniform sampler2D tDiffuse;
uniform float uDepth;
uniform float uMirror;
uniform float uMirrored;
varying vec4 vUvP;
varying vec3 vW;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float box(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }

void main() {
  float body = box(vW.xz, vec2(0.93, 2.2), 0.5);
  float shade = uDepth * (0.92 * smoothstep(0.22, -0.35, body) + 0.30 * exp(-max(body, 0.0) * 2.1));
  shade = min(shade, 0.96);
  vec4 refl = vec4(0.0);
  if (uMirrored > 0.5) {
    vec2 uv = vUvP.xy / vUvP.w;
    float blur = mix(0.0015, 0.010, smoothstep(-0.3, 1.5, body));
    float a = hash(gl_FragCoord.xy) * 6.2831;
    for (int i = 0; i < 9; i++) {
      float r = sqrt((float(i) + 0.5) / 9.0) * blur;
      float t = a + float(i) * 2.39996;
      refl += texture2D(tDiffuse, uv + vec2(cos(t), sin(t) * 1.7) * r);
    }
    refl /= 9.0;
  }
  float k = uMirror * exp(-max(body, 0.0) * 0.55);
  gl_FragColor = vec4(refl.rgb / max(refl.a, 0.001), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float ra = clamp(refl.a, 0.0, 1.0) * k;
  vec3 sh = linearToOutputTexel(vec4(color, 1.0)).rgb;
  gl_FragColor = vec4(gl_FragColor.rgb * ra + sh * shade * (1.0 - ra), ra + shade * (1.0 - ra));
}`;

export function createFloor(look: Look['floor'], mirror: boolean, width: number, height: number) {
  const geometry = new PlaneGeometry(40, 40);
  const uniforms = {
    color: { value: new Color() }, tDiffuse: { value: null as Texture | null }, textureMatrix: { value: null },
    uDepth: { value: look.depth }, uMirror: { value: look.mirror }, uMirrored: { value: mirror ? 1 : 0 },
  };
  let mesh: Mesh;
  if (mirror) {
    mesh = new Reflector(geometry, {
      textureWidth: Math.round(width * 0.4), textureHeight: Math.round(height * 0.4), multisample: 0,
      shader: { name: 'BayFloor', uniforms, vertexShader: floorVertex, fragmentShader: floorFragment },
    });
  } else {
    mesh = new Mesh(geometry, new ShaderMaterial({ uniforms, vertexShader: floorVertex.replace('textureMatrix * vec4(position, 1.0)', 'vec4(0.0,0.0,0.0,1.0)').replace('uniform mat4 textureMatrix;', ''), fragmentShader: floorFragment }));
  }
  const mat = mesh.material as ShaderMaterial;
  mat.uniforms.color.value = new Color(look.shadow);
  mat.transparent = true;
  mat.premultipliedAlpha = true;
  mat.depthWrite = false;
  mesh.renderOrder = -1;
  mesh.rotation.x = -Math.PI / 2;
  mesh.updateMatrixWorld();
  return { mesh, uniforms: mat.uniforms };
}
