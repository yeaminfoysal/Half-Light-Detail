import {
  ACESFilmicToneMapping, Color, DataTexture, MathUtils, PerspectiveCamera, Plane, Raycaster, Scene, SpotLight, type Texture, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { Reflector } from 'three/addons/objects/Reflector.js';
import { loadCar, MIRROR_LAYER, type Car } from './car';
import type { PaintUniforms } from './paint';
import { PolishMask } from './polish-mask';
import { createFloor, createRooms } from './studio';
import { readShot, readStory, shots } from './story';
import { createSwirlTexture } from './swirl-texture';

/** Everything the scene needs to know about the page. It never touches the DOM, so it can run in a worker. */
export interface BayOptions {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  width: number;
  height: number;
  ratio: number;
  /** Phones and small tablets: smaller textures, no floor reflection. */
  small: boolean;
  /** The visitor asked for less motion. */
  calm: boolean;
  tell: Tell;
}

export interface BayEvents {
  ready: [];
  /** Share of the paint facing the visitor that they have polished, 0 to 1. */
  polish: [done: number];
  lights: [on: boolean];
  lamp: [x: number, y: number, onPaint: boolean, pressed: boolean];
  /** No WebGL here, the model did not load, or the graphics driver gave up. */
  fail: [why: 'webgl' | 'load' | 'lost', detail: string];
}
export type Tell = <K extends keyof BayEvents>(event: K, ...args: BayEvents[K]) => void;

const DARK = new Color('#0b100f');
const LIGHT = new Color('#e4e8e6');
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt));

export class Bay {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.1, 60);
  car!: Car;
  /** Scroll position in the story, 0 (hero) to 4 (handover). Set it freely; the scene eases after it. */
  story = 0;
  private s = 0;
  private lit = 0;
  private lights = false;
  private rooms!: { dark: Texture; light: Texture };
  private readonly background = DARK.clone();
  private todo: Vector3[] = [];
  private total = 1;
  private shift = new Vector2(9, 9);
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
  private visible = false;
  private running = false;
  private power = 0;
  private ratio = 1;
  private pace = 16;
  private paceFrames = 0;
  private readonly small: boolean;
  private readonly calm: boolean;
  private width: number;
  private height: number;
  private lastLamp = '';
  private readonly tmp = new Vector3();
  private readonly view = new Vector3();
  private readonly catchPlane = new Plane();

  constructor(private options: BayOptions) {
    const { canvas } = options;
    this.small = options.small;
    this.calm = options.calm;
    this.width = options.width;
    this.height = options.height;
    this.ratio = Math.min(options.ratio, 1.5);
    // Without a real graphics chip this would crawl, so refuse and let the page show its still.
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
    canvas.addEventListener('webglcontextlost', () => { this.visible = false; options.tell('fail', 'lost', 'context lost'); });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.ratio);
    const blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    blank.needsUpdate = true;
    this.uniforms = {
      uSwirl: { value: createSwirlTexture(this.small ? 1024 : 2048, 5200) },
      uMask: { value: blank },
      uLampPos: { value: this.lampPos }, uLamp: { value: 0 }, uSweep: { value: 10 }, uSweepGlow: { value: 0 }, uWear: { value: 1 }, uBeads: { value: 0 }, uDry: { value: -9 },
      uLampColor: { value: new Color('#fff0d2') },
    };
  }

  async load(url: string) {
    this.scene.background = this.background;
    const car = loadCar(url, this.uniforms);
    this.rooms = createRooms(this.renderer, this.small ? 512 : 1024);
    this.scene.environment = this.rooms.dark;
    this.scene.environmentIntensity = 0;
    this.car = await car;
    this.scene.add(this.car.root, this.lamp, this.lamp.target);

    this.mask = new PolishMask(this.car.painted, this.car.uvAttribute, 1024);
    this.mask.clear(this.renderer);
    this.uniforms.uMask.value = this.mask.target.texture;

    this.resize();
    const size = this.renderer.getDrawingBufferSize(new Vector2());
    this.floor = createFloor(this.background, !this.small, size.x, size.y);
    this.scene.add(this.floor.mesh);

    this.frameCamera(0);
    this.camera.updateMatrixWorld();
    this.chart();
    await this.renderer.compileAsync(this.scene, this.camera);
    // Draw once out of sight, so anything the driver still has to prepare never shows as a stutter.
    this.power = 1;
    this.frame(0);
    this.power = 0;
    this.time = 0;
    this.options.tell('ready');
  }

  /** Show the scene. With the intro the ceiling lights flicker on; without it they already are. */
  begin(intro: boolean) {
    this.power = intro ? 0 : 1;
    // Start with the light already under the ring instead of gliding in from somewhere else.
    for (let i = 0; i < 3; i++) this.aimLamp(1);
    this.show(true);
  }

  show(visible: boolean) {
    this.visible = visible;
    if (visible) this.start();
  }

  setStory(story: number) { this.story = story; }

  /** Pointer positions run from 0 to 1 across the canvas. */
  move(x: number, y: number) {
    this.pointer.set(x * 2 - 1, 1 - y * 2);
    this.guided = false;
    this.idleSince = this.time;
  }

  press(x: number, y: number) { this.move(x, y); this.pressed = true; }

  lift() { this.pressed = false; this.mask?.lift(); }

  resize(w = this.width, h = this.height) {
    if (!w || !h) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.shift.set(9, 9);
  }

  /** List the patches of paint the visitor can see from the hero, so polishing can be counted. */
  private chart() {
    const cells = new Map<string, Vector3>();
    const p = new Vector3(), n = new Vector3(), v = new Vector3();
    for (const mesh of this.car.painted) {
      const { position, normal } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i += 2) {
        p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
        n.fromBufferAttribute(normal, i).transformDirection(mesh.matrixWorld);
        if (n.dot(v.copy(this.camera.position).sub(p).normalize()) < 0.25) continue;
        v.copy(p).project(this.camera);
        if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
        const key = `${Math.round(p.x / 0.09)},${Math.round(p.y / 0.09)},${Math.round(p.z / 0.09)}`;
        if (!cells.has(key)) cells.set(key, p.clone());
      }
    }
    this.todo = [...cells.values()];
    this.total = Math.max(1, this.todo.length);
  }

  private tally(at: Vector3) {
    const left = this.todo.filter((c) => c.distanceToSquared(at) > 0.04);
    if (left.length === this.todo.length) return;
    this.todo = left;
    this.options.tell('polish', 1 - left.length / this.total);
  }

  private frameCamera(dt: number) {
    const { aspect } = this.camera;
    const wide = aspect > 1.15;
    const shot = readShot(shots[wide ? 'wide' : 'tall'], this.s);
    const still = this.guided || this.calm;
    this.drift.x = damp(this.drift.x, still ? 0 : this.pointer.x, 2.2, dt);
    this.drift.y = damp(this.drift.y, still ? 0 : this.pointer.y, 2.2, dt);
    const settle = 1 - (1 - this.power) ** 3;
    const yaw = shot.yaw + this.drift.x * 0.05 - (1 - settle) * 0.12;
    const dist = shot.dist * Math.max(1, (wide ? 1.6 : 0.5) / aspect);
    this.camera.position.set(Math.sin(yaw) * dist, shot.height + this.drift.y * 0.1, Math.cos(yaw) * dist);
    this.camera.lookAt(...shot.look);
    const [x, y] = shot.shift;
    if (Math.abs(x - this.shift.x) + Math.abs(y - this.shift.y) > 1e-4) {
      const { width: w, height: h } = this;
      this.camera.setViewOffset(w, h, w * x, h * y, w, h);
      this.shift.set(x, y);
    }
  }

  /** Move the car's own parts to where the scroll says they should be. */
  private playStory(dt: number) {
    const goal = this.calm ? [0, 0.99, 1.65, 2.8, 4][Math.min(4, Math.ceil(this.story - 0.15))] ?? 0 : this.story;
    this.s = this.calm ? goal : damp(this.s, goal, 7, dt);
    if (Math.abs(this.s - goal) < 1e-4) this.s = goal;
    const now = readStory(this.s);
    const u = this.uniforms;
    u.uSweep.value = now.correct <= 0 ? 10 : 2.5 - now.correct * 5;
    u.uSweepGlow.value = Math.min(1, now.correct * 12, (1 - now.correct) * 12);
    u.uBeads.value = now.dry >= 1 ? 0 : now.beads;
    u.uDry.value = -2.6 + now.dry * 5.4;
    this.car.setDoor(now.door);
    if (now.lit !== this.lights) {
      this.lights = now.lit;
      this.options.tell('lights', now.lit);
    }
    this.lit = this.calm ? Number(this.lights) : MathUtils.clamp(this.lit + (this.lights ? dt / 0.9 : -dt / 0.5), 0, 1);
    return now;
  }

  private aimLamp(dt: number) {
    // Resting off the car, the lamp soon moves by itself again. Resting on the paint, leave the visitor alone.
    if (!this.guided && !this.pressed && this.time - this.idleSince > (this.onPaint ? 9 : 1.8)) this.guided = true;
    if (this.guided) {
      // Idle sweep over the hood and fender, so the marks show up before anyone touches the page.
      const t = this.calm ? 3.6 : this.time * 0.42;
      this.tmp.set(-0.42 + Math.sin(t) * 0.46, 0.74, 1.55 + Math.sin(t * 1.7 + 0.6) * 0.42).project(this.camera);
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
        this.tally(found.point);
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
    const inHero = this.s < 0.06;
    const target = !inHero ? 0 : (this.onPaint ? 1 : 0.35) * Math.min(1, Math.max(0, this.power * 2 - 0.9));
    this.lampLevel = damp(this.lampLevel, target, 6, dt);
    this.uniforms.uLamp.value = this.lampLevel;
    this.lamp.position.copy(this.lampPos);
    this.lamp.target.position.copy(this.hit);
    this.lamp.intensity = this.lampLevel * 0.9;
    this.floor.uniforms.uLampPos.value.copy(this.lampPos);
    this.floor.uniforms.uLamp.value = this.lampLevel;
    const x = (this.pointer.x + 1) / 2, y = (1 - this.pointer.y) / 2, on = inHero && this.onPaint && this.lampLevel > 0.25;
    const now = on ? `${x.toFixed(4)},${y.toFixed(4)},${this.pressed}` : 'off';
    if (now !== this.lastLamp) { this.lastLamp = now; this.options.tell('lamp', x, y, on, this.pressed); }
  }

  /** Advance and draw one frame. Public so stills can be captured without a running clock. */
  frame(dt: number) {
    this.time += dt;
    if (this.calm) this.power = 1;
    this.power = Math.min(1, this.power + dt / 1.7);
    const now = this.playStory(dt);
    // Tubes catch, dip, then hold, like cold fluorescents.
    const p = this.power;
    const strike = (t: number) => (t < 0.12 ? t * 5 : t < 0.2 ? 0.18 : t < 0.27 ? 0.75 : t < 0.33 ? 0.35 : 0.35 + ((t - 0.33) / 0.67) * 0.65);
    const bright = this.lit > 0 ? strike(this.lit) : 0;
    this.scene.environment = this.lit > 0.02 ? this.rooms.light : this.rooms.dark;
    this.scene.environmentIntensity = this.lit > 0.02 ? 0.25 + bright * 0.75 : strike(p);
    this.background.lerpColors(DARK, LIGHT, bright);
    const floor = this.floor.uniforms;
    floor.uLevel.value = strike(p);
    floor.uLit.value = bright;
    // On tall screens the copy sits over the floor, so keep the reflection quiet there.
    if (!this.small) floor.uMirror.value = this.camera.aspect > 1.15 ? 1 : 0.22;
    if (this.car.headlight) this.car.headlight.emissiveIntensity = Math.max(0, p - 0.5) * 1.7;
    this.frameCamera(dt);
    this.aimLamp(dt);
    if (now.cabin > 0) {
      this.lamp.position.set(-1.0, 1.75, 0.35);
      this.lamp.target.position.set(0, 0.45, -0.05);
      this.lamp.intensity = now.cabin * 9;
    }
    this.lamp.angle = now.cabin > 0 ? 0.8 : 0.62;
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
      this.scene.background = null;
      this.renderer.setClearColor(0, 0);
      draw.apply(mesh, args);
      this.scene.background = this.background;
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

  /** Used by the capture tools: put the lamp somewhere and leave it there. */
  point(x: number, y: number, pressed = false) {
    this.move(x, y);
    this.pressed = pressed;
    if (!pressed) this.mask.lift();
  }

  private start() {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    const loop = (now: number) => {
      if (!this.visible) { this.running = false; return; }
      this.keepPace(now - this.lastFrame);
      this.frame(Math.min(0.05, (now - this.lastFrame) / 1000));
      this.lastFrame = now;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
