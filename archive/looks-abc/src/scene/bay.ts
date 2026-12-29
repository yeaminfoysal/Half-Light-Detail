import {
  NeutralToneMapping, Color, DataTexture, PerspectiveCamera, Plane, Raycaster, Scene, SpotLight, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { Reflector } from 'three/addons/objects/Reflector.js';
import { loadCar, MIRROR_LAYER, type Car } from './car';
import type { PaintUniforms } from './paint';
import { PolishMask } from './polish-mask';
import type { Look } from './looks';
import { createFloor, createRoom } from './studio';
import { createSwirlTexture } from './swirl-texture';

export interface BayOptions {
  canvas: HTMLCanvasElement;
  host: HTMLElement;
  look: Look;
  onReady?: () => void;
  onFirstMove?: () => void;
  onFirstPolish?: () => void;
  onLamp?: (x: number, y: number, onPaint: boolean, pressed: boolean, held: boolean) => void;
  /** Screen y of the floor's horizon, so page scenery can line up with the 3D camera. */
  onHorizon?: (y: number) => void;
}

const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

export class Bay {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.1, 60);
  car!: Car;
  private uniforms: PaintUniforms;
  private mask!: PolishMask;
  private floor!: ReturnType<typeof createFloor>;
  private lamp = new SpotLight('#fff1d6', 0, 5, 0.62, 1, 1.6);
  private ray = Object.assign(new Raycaster(), { firstHitOnly: true });
  private pointer = new Vector2(2, 2);
  private drift = new Vector2();
  private hit = new Vector3(-0.4, 0.75, 1.7);
  private normal = new Vector3(0, 1, 0);
  private lampPos = new Vector3(-0.4, 1.4, 1.9);
  private lampLevel = 0;
  private onPaint = false;
  private pressed = false;
  private guided = true;
  private idleSince = 0;
  private time = 0;
  private lastFrame = 0;
  private visible = true;
  private running = false;
  private power = 0;
  private hush = 0;
  private horizonStale = true;
  private ratio = 1;
  private pace = 16;
  private paceFrames = 0;
  private readonly small: boolean;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly tmp = new Vector3();
  private readonly view = new Vector3();
  private readonly catchPlane = new Plane();

  constructor(private options: BayOptions) {
    const { canvas } = options;
    this.small = matchMedia('(max-width: 820px), (pointer: coarse)').matches;
    this.ratio = Math.min(devicePixelRatio, 1.5);
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = options.look.exposure;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(this.ratio);
    const blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    blank.needsUpdate = true;
    this.uniforms = {
      uSwirl: { value: createSwirlTexture(this.small ? 1024 : 2048, 5200) },
      uMask: { value: blank },
      uLampPos: { value: this.lampPos }, uLamp: { value: 0 }, uSweep: { value: 10 }, uSweepGlow: { value: 0 }, uWear: { value: 1 }, uRough: { value: options.look.rough }, uSwirlGain: { value: options.look.swirl },
      uLampColor: { value: new Color(options.look.lamp) },
    };
  }

  async load(url: string) {
    const { look } = this.options;
    this.scene.environment = createRoom(this.renderer, look.room);
    this.scene.environmentIntensity = 0;
    this.car = await loadCar(url, this.uniforms, look);
    this.scene.add(this.car.root, this.lamp, this.lamp.target);

    this.mask = new PolishMask(this.car.painted, this.car.uvAttribute, 1024);
    this.mask.clear(this.renderer);
    this.uniforms.uMask.value = this.mask.target.texture;

    this.resize();
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    this.floor = createFloor(look.floor, !this.small, size.x, size.y);
    this.scene.add(this.floor.mesh);

    this.bind();
    await this.renderer.compileAsync(this.scene, this.camera);
    this.options.onReady?.();
    this.start();
  }

  private bind() {
    const { host } = this.options;
    const place = (e: PointerEvent) => {
      const r = this.options.canvas.getBoundingClientRect();
      this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      if (this.guided && e.pointerType === 'mouse') this.options.onFirstMove?.();
      this.guided = false;
      this.idleSince = this.time;
    };
    host.addEventListener('pointermove', place, { passive: true });
    host.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('a, button') || e.button > 0) return;
      place(e);
      this.pressed = true;
    });
    const release = () => { this.pressed = false; this.mask.lift(); };
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);
    new ResizeObserver(() => this.resize()).observe(this.options.canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.start(); }).observe(this.options.canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.start(); });
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.options.canvas;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.horizonStale = true;
    this.camera.aspect = aspect;
    const [sx, sy] = this.view3().shift;
    this.camera.setViewOffset(w, h, w * sx, h * sy, w, h);
    this.camera.updateProjectionMatrix();
  }

  private get isWide() { return this.camera.aspect > 1.15; }
  private view3() { return this.isWide ? this.options.look.wide : this.options.look.tall; }

  private frameCamera(dt: number) {
    const { aspect } = this.camera;
    const v = this.view3();
    const still = this.guided || this.calm;
    this.drift.x = damp(this.drift.x, still ? 0 : this.pointer.x, 2.2, dt);
    this.drift.y = damp(this.drift.y, still ? 0 : this.pointer.y, 2.2, dt);
    const arrive = (1 - this.power) ** 3;
    const yaw = v.yaw + this.drift.x * 0.05 - arrive * 0.16;
    const dist = v.dist * (this.isWide ? Math.max(1, 1.6 / aspect) : Math.max(1, 0.5 / aspect));
    this.camera.position.set(Math.sin(yaw) * dist, v.height + this.drift.y * 0.1, Math.cos(yaw) * dist);
    this.camera.lookAt(...v.look);
    if (this.horizonStale) {
      this.camera.updateMatrixWorld();
      this.tmp.set(-Math.sin(v.yaw) * 1e4, 0, -Math.cos(v.yaw) * 1e4).project(this.camera);
      this.options.onHorizon?.(((1 - this.tmp.y) / 2) * this.options.canvas.clientHeight);
      this.horizonStale = false;
    }
  }

  private aimLamp(dt: number) {
    // Resting off the car, the lamp soon moves by itself again; resting on the paint, leave the visitor alone.
    if (!this.guided && !this.pressed && this.time - this.idleSince > (this.onPaint ? 9 : 1.8)) this.guided = true;
    if (this.guided) {
      // Idle sweep over the hood and fender, so the marks show up before anyone touches the page.
      const t = this.calm ? 0.4 : this.time * 0.42;
      const { at, reach } = this.options.look.sweep;
      this.tmp.set(at[0] + Math.sin(t) * reach[0], at[1] + Math.sin(t * 1.3) * reach[1], at[2] + Math.sin(t * 1.7 + 0.6) * reach[2]).project(this.camera);
      this.pointer.set(this.tmp.x, this.tmp.y);
    }
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.pointer, this.camera);
    const found = this.ray.intersectObjects(this.car.painted, false)[0];
    this.onPaint = !!found;
    const ease = this.pressed ? 26 : 14;
    if (found?.face) {
      const n = this.tmp.copy(found.normal ?? found.face.normal).transformDirection(found.object.matrixWorld);
      if (n.dot(this.ray.ray.direction) > 0) n.negate();
      const k = 1 - Math.exp(-ease * dt);
      this.hit.lerp(found.point, k);
      this.normal.lerp(n, 1 - Math.exp(-9 * dt)).normalize();
      if (this.pressed) {
        this.mask.paint(this.renderer, found.point, 0.17);
        this.options.onFirstPolish?.();
      }
    } else {
      this.mask.lift();
      this.catchPlane.setFromNormalAndCoplanarPoint(this.view.copy(this.ray.ray.direction).negate(), this.hit);
      const p = this.ray.ray.intersectPlane(this.catchPlane, this.tmp);
      if (p) this.hit.lerp(p, 1 - Math.exp(-6 * dt));
    }
    // Hold the lamp where its reflection lands exactly under the cursor.
    this.view.copy(this.hit).sub(this.camera.position).normalize();
    const mirrored = this.tmp.copy(this.view).reflect(this.normal);
    if (mirrored.dot(this.normal) < 0.25) mirrored.addScaledVector(this.normal, 0.4).normalize();
    this.lampPos.copy(this.hit).addScaledVector(mirrored, 0.62);
    this.lampPos.y = Math.max(this.lampPos.y, 0.08);
    const target = (this.onPaint ? 1 : 0.35) * Math.min(1, Math.max(0, this.power * 2 - 0.9));
    this.lampLevel = damp(this.lampLevel, target, 6, dt);
    this.uniforms.uLamp.value = this.lampLevel;
    this.lamp.position.copy(this.lampPos);
    this.lamp.target.position.copy(this.hit);
    this.lamp.intensity = this.lampLevel * 0.9;
    this.options.onLamp?.((this.pointer.x + 1) / 2, (1 - this.pointer.y) / 2, this.onPaint && this.lampLevel > 0.25, this.pressed, this.onPaint && !this.guided);
  }

  /** Advance and draw one frame. Public so stills can be captured without a running clock. */
  frame(dt: number) {
    this.time += dt;
    if (this.calm) this.power = 1;
    this.power = Math.min(1, this.power + dt / 1.7);
    const p = this.power;
    // The room drops back while the visitor holds the lamp on the paint.
    this.hush = damp(this.hush, this.onPaint ? this.options.look.dim * (this.guided ? 0.45 : 1) : 0, 4, dt);
    const level = Math.min(1, p * 1.6) * (1 - this.hush);
    this.scene.environmentIntensity = level;
    if (this.car.headlight) this.car.headlight.emissiveIntensity = Math.max(0, p - 0.5) * 1.7;
    this.frameCamera(dt);
    this.aimLamp(dt);
    this.mirrorPass();
    this.renderer.render(this.scene, this.camera);
  }

  /** The floor reflection is blurred anyway, so draw it without the lamp and scratch work. */
  private mirrorPass() {
    const mesh = this.floor.mesh;
    if (mesh.userData.patched || this.small) return;
    (mesh as Reflector).getReflectionCamera(this.camera).layers.set(MIRROR_LAYER);
    const draw = mesh.onBeforeRender;
    const lamp = this.uniforms.uLamp;
    mesh.onBeforeRender = (...args) => {
      const level = lamp.value;
      lamp.value = 0;
      draw.apply(mesh, args);
      lamp.value = level;
    };
    mesh.userData.patched = true;
  }

  /** Trade resolution for smoothness on slower graphics. */
  private keepPace(ms: number) {
    if (this.time < 2.5 || ms > 200) return;
    this.pace += (ms - this.pace) * 0.08;
    if (++this.paceFrames < 45 || this.pace < 21 || this.ratio <= 0.8) return;
    this.ratio = Math.max(0.8, this.ratio * 0.85);
    this.renderer.setPixelRatio(this.ratio);
    this.resize();
    this.paceFrames = 0;
  }

  point(x: number, y: number, pressed = false) {
    this.pointer.set(x * 2 - 1, 1 - y * 2);
    this.guided = false;
    this.pressed = pressed;
    this.idleSince = this.time;
    if (!pressed) this.mask.lift();
  }

  private start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const loop = (now: number) => {
      if (!this.visible || document.hidden) { this.running = false; return; }
      this.keepPace(now - this.lastFrame);
      this.frame(Math.min(0.05, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
