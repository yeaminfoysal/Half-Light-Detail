import {
  AddEquation, Color, CustomBlending, DoubleSide, LinearFilter, Mesh, OneFactor, OrthographicCamera, RedFormat, Scene,
  ShaderMaterial, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';

/** Records where the visitor has polished, painted straight into the car's unwrapped texture space. */
export class PolishMask {
  readonly target: WebGLRenderTarget;
  private scene = new Scene();
  private camera = new OrthographicCamera();
  private material: ShaderMaterial;
  private last: Vector3 | null = null;

  constructor(meshes: Mesh[], uvAttribute: 'uv' | 'uv1', size: number) {
    this.target = new WebGLRenderTarget(size, size, {
      format: RedFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false,
    });
    this.material = new ShaderMaterial({
      uniforms: { brush: { value: new Vector3() }, radius: { value: 0.2 }, amount: { value: 0.1 }, nudge: { value: new Vector2() } },
      vertexShader: /* glsl */ `
        ${uvAttribute === 'uv1' ? 'attribute vec2 uv1;' : ''}
        uniform vec2 nudge; varying vec3 vP;
        void main() {
          vP = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = vec4((${uvAttribute} + nudge) * 2.0 - 1.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 brush; uniform float radius; uniform float amount; varying vec3 vP;
        void main() {
          float d = distance(vP, brush) / radius;
          if (d > 1.0) discard;
          gl_FragColor = vec4(amount * smoothstep(1.0, 0.35, d), 0.0, 0.0, 1.0);
        }`,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
      depthTest: false, depthWrite: false, side: DoubleSide,
    });
    for (const m of meshes) {
      const copy = new Mesh(m.geometry, this.material);
      copy.matrixAutoUpdate = false;
      copy.matrixWorldAutoUpdate = false;
      copy.matrixWorld.copy(m.matrixWorld);
      copy.frustumCulled = false;
      this.scene.add(copy);
    }
  }

  lift() { this.last = null; }

  paint(renderer: WebGLRenderer, point: Vector3, radius: number) {
    const from = this.last ?? point;
    const steps = Math.min(8, Math.max(1, Math.ceil(from.distanceTo(point) / (radius * 0.35))));
    const texel = 1 / this.target.width;
    const prev = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    this.material.uniforms.radius.value = radius;
    this.material.uniforms.amount.value = 0.05;
    for (let i = 1; i <= steps; i++) {
      this.material.uniforms.brush.value.lerpVectors(from, point, i / steps);
      // Nudged copies bleed the stroke past each texture island so no seams show.
      for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        this.material.uniforms.nudge.value.set(x * texel, y * texel);
        renderer.render(this.scene, this.camera);
      }
    }
    renderer.setRenderTarget(prev);
    renderer.autoClear = autoClear;
    this.last = (this.last ?? new Vector3()).copy(point);
  }

  clear(renderer: WebGLRenderer) {
    const prev = renderer.getRenderTarget();
    const color = renderer.getClearColor(new Color());
    const alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.setClearColor(color, alpha);
    renderer.setRenderTarget(prev);
  }
}
