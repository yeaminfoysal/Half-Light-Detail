import { CanvasTexture, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, type Texture } from 'three';

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Hairline scratches as seen by a lamp. RG stores the direction of each scratch, alpha its depth.
 * The paint shader lights a scratch only when the lamp sits across it, which is what makes
 * real swirl marks look like rings around the light.
 */
export function createSwirlTexture(size: number, count: number): Texture {
  const canvas = typeof OffscreenCanvas === 'undefined' ? Object.assign(document.createElement('canvas'), { width: size, height: size }) : new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const rnd = random(7);
  const unit = size / 1024;
  ctx.lineCap = 'butt';

  for (let i = 0; i < count; i++) {
    const radius = (50 + rnd() ** 2 * 620) * unit;
    const length = (36 + rnd() * 190) * unit;
    const start = rnd() * Math.PI * 2;
    const span = Math.min(length / radius, 2.4);
    const px = rnd() * size;
    const py = rnd() * size;
    const cx = px - Math.cos(start + span / 2) * radius;
    const cy = py - Math.sin(start + span / 2) * radius;
    const steps = Math.max(3, Math.ceil(span / 0.16));
    const deep = rnd() > 0.93;
    ctx.lineWidth = (deep ? 1.7 : 0.75 + rnd() * 0.5) * unit;
    const alpha = deep ? 1 : 0.3 + rnd() * 0.55;

    for (let s = 0; s < steps; s++) {
      const a0 = start + (span * s) / steps;
      const a1 = start + (span * (s + 1)) / steps;
      const mid = (a0 + a1) / 2 + Math.PI / 2;
      const r = Math.round((Math.cos(mid) * 0.5 + 0.5) * 255);
      const g = Math.round((Math.sin(mid) * 0.5 + 0.5) * 255);
      const fade = Math.sin((Math.PI * (s + 0.5)) / steps);
      ctx.strokeStyle = `rgba(${r},${g},0,${alpha * (0.35 + 0.65 * fade)})`;
      for (const ox of [0, px < size / 2 ? size : -size]) {
        for (const oy of [0, py < size / 2 ? size : -size]) {
          ctx.beginPath();
          ctx.arc(cx + ox, cy + oy, radius, a0, a1 + 0.004);
          ctx.stroke();
        }
      }
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = NoColorSpace;
  tex.premultiplyAlpha = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.flipY = false;
  tex.anisotropy = 8;
  return tex;
}
