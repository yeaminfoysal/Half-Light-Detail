import { Color, MeshPhysicalMaterial, Vector3, type Texture } from 'three';

export interface PaintUniforms {
  uSwirl: { value: Texture };
  uMask: { value: Texture };
  uLampPos: { value: Vector3 };
  uLamp: { value: number };
  /** World z of the correction line. Paint ahead of it (larger z) is finished. */
  uSweep: { value: number };
  uSweepGlow: { value: number };
  uWear: { value: number };
  /** Water on the coating: how full the beads are, and the world z the air line has dried up to. */
  uBeads: { value: number };
  uDry: { value: number };
  uLampColor: { value: Color };
}

const vertexHead = /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNormal;
varying vec2 vMaskUv;
`;

const fragmentHead = /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNormal;
varying vec2 vMaskUv;
uniform sampler2D uSwirl;
uniform sampler2D uMask;
uniform vec3 uLampPos;
uniform vec3 uLampColor;
uniform float uLamp;
uniform float uSweep;
uniform float uSweepGlow;
uniform float uWear;
uniform float uBeads;
uniform float uDry;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Round drops scattered on a grid. xy is the slope of the drop, z its height, w its coverage.
vec4 beads(vec2 q, float size, float seed, float full) {
  vec2 g = q / size, cell = floor(g);
  vec4 best = vec4(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = cell + vec2(x, y);
    float a = hash13(vec3(c, seed)), b = hash13(vec3(c, seed + 5.0)), k = hash13(vec3(c, seed + 9.0));
    float r = mix(0.16, 0.56, k * k) * full * step(0.42, a);
    vec2 d = g - c - vec2(a, b);
    float l = length(d) / max(r, 0.001);
    if (l < 1.0 && r > 0.03) {
      float h = sqrt(1.0 - l * l);
      if (h * r > best.z * best.w) best = vec4(d / r, h, 1.0);
    }
  }
  return best;
}

// One planar projection of the scratch map. u and v are the world axes of the projection.
float scratches(vec2 uv, vec3 u, vec3 v, vec3 n, vec3 h, float tight) {
  vec4 s = texture2D(uSwirl, uv);
  if (s.a < 0.004) return 0.0;
  vec2 d = s.rg / s.a * 2.0 - 1.0;
  vec3 t = u * d.x + v * d.y;
  t = normalize(t - n * dot(n, t));
  float across = dot(h, t);
  return s.a * exp(-across * across * tight);
}

float swirlLight(vec3 p, vec3 n, vec3 h) {
  vec3 w = pow(abs(n), vec3(6.0));
  w /= w.x + w.y + w.z;
  float g = 0.0;
  for (int i = 0; i < 2; i++) {
    float k = i == 0 ? 0.38 : 0.66;
    vec3 q = p * k + float(i) * 0.37;
    float tight = i == 0 ? 95.0 : 60.0;
    float layer = 0.0;
    if (w.x > 0.02) layer += w.x * scratches(q.zy, vec3(0, 0, 1), vec3(0, 1, 0), n, h, tight);
    if (w.y > 0.02) layer += w.y * scratches(q.xz, vec3(1, 0, 0), vec3(0, 0, 1), n, h, tight);
    if (w.z > 0.02) layer += w.z * scratches(q.xy, vec3(1, 0, 0), vec3(0, 1, 0), n, h, tight);
    g += layer * (i == 0 ? 1.0 : 0.6);
  }
  return g;
}
`;

export function createPaint(aoMap: Texture | null, uniforms: PaintUniforms, color: string, trim = false) {
  const mat = new MeshPhysicalMaterial({
    color,
    metalness: trim ? 0.4 : 0.72,
    roughness: trim ? 0.4 : 0.42,
    clearcoat: 1,
    clearcoatRoughness: 0.012,
    aoMap,
    aoMapIntensity: 0.9,
  });
  const maskAttr = aoMap && aoMap.channel === 1 ? 'uv1' : 'uv';
  mat.customProgramCacheKey = () => `paint-${maskAttr}`;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertexHead}`)
      .replace(
        '#include <project_vertex>',
        /* glsl */ `#include <project_vertex>
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWNormal = normalize(mat3(modelMatrix) * objectNormal);
        vMaskUv = ${maskAttr};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentHead}`)
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        /* glsl */ `#include <clearcoat_normal_fragment_maps>
        vec4 drop = vec4(0.0);
        vec3 paintN = normalize(vWNormal);
        if (uBeads > 0.001 && paintN.y > 0.2) {
          float full = uBeads * smoothstep(0.2, 0.55, paintN.y) * smoothstep(uDry - 0.05, uDry + 0.3, vWPos.z);
          drop = beads(vWPos.xz, 0.034, 1.0, full);
          if (drop.w < 0.5) drop = beads(vWPos.xz + 0.013, 0.013, 3.0, full);
          if (drop.w > 0.5) {
            vec3 dropN = normalize(paintN * (drop.z + 0.12) + vec3(drop.x, 0.0, drop.y));
            clearcoatNormal = normalize((viewMatrix * vec4(dropN, 0.0)).xyz);
          }
        }`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        /* glsl */ `#include <lights_physical_fragment>
        float swept = smoothstep(uSweep - 0.012, uSweep + 0.012, vWPos.z);
        float worked = max(swept, smoothstep(0.05, 0.75, texture2D(uMask, vMaskUv).r));
        float wear = uWear * (1.0 - worked);
        material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.15, wear);
        material.roughness = mix(material.roughness, 0.5, wear);`,
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        if (uLamp > 0.001) {
          vec3 N = normalize(vWNormal);
          vec3 V = normalize(cameraPosition - vWPos);
          vec3 toLamp = uLampPos - vWPos;
          float dist = length(toLamp);
          vec3 L = toLamp / dist;
          vec3 H = normalize(L + V);
          float NoH = max(dot(N, H), 0.0);
          float facing = smoothstep(0.0, 0.2, dot(N, L));
          float atten = uLamp * facing / (1.0 + dist * dist * 1.6);

          // Scratches catch the lamp in a pool around the reflection.
          float pool = pow(NoH, 15.0) + pow(NoH, 5.0) * 0.18;
          float reach = pool * wear * atten;
          if (reach > 0.004) outgoingLight += uLampColor * swirlLight(vWPos, N, H) * reach * 3.0;

          // Tired clear coat scatters light into a milky haze. Finished paint gives a clean disc.
          float RoL = dot(reflect(-V, N), L);
          float disc = smoothstep(0.9952, 0.9978, RoL);
          float halo = pow(max(RoL, 0.0), 260.0);
          outgoingLight += uLampColor * atten * (disc * mix(2.2, 0.8, wear) + halo * mix(0.10, 0.34, wear));
          outgoingLight += uLampColor * vec3(0.55, 0.8, 0.7) * pow(NoH, 9.0) * wear * atten * 0.05;

          // Metallic flake, only where the lamp reaches it.
          float px = length(fwidth(vWPos));
          vec3 cell = floor(vWPos * 420.0);
          float flake = step(0.965, hash13(cell)) * hash13(cell + 7.0);
          outgoingLight += diffuseColor.rgb * flake * pow(NoH, 14.0) * atten * 9.0 * smoothstep(0.006, 0.0015, px);
        }
        if (uSweepGlow > 0.001) {
          float edge = (vWPos.z - uSweep) / 0.018;
          outgoingLight += uLampColor * exp(-edge * edge) * uSweepGlow;
        }
        if (drop.w > 0.5) {
          // A drop is a small lens: dark where it bends light away, bright on the far side.
          float edge = 1.0 - drop.z;
          outgoingLight *= 1.0 - 0.38 * edge * edge;
          outgoingLight += diffuseColor.rgb * smoothstep(0.1, 0.9, dot(drop.xy, vec2(-0.35, 0.8))) * 0.9;
        }
        #include <opaque_fragment>`,
      );
  };
  return mat;
}
