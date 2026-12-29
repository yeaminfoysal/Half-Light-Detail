// node tools/shot.mjs <outDir> <scenario...>   Stills of the hero at a settled, repeatable state.
import { chromium } from 'playwright-core';
const [out, look, ...want] = process.argv.slice(2);
const rub = [[0.62, 0.42], [0.74, 0.5], [0.62, 0.5], [0.76, 0.56], [0.64, 0.45], [0.72, 0.46]];
const close = { x: 700, y: 330, width: 560, height: 300 };
const all = {
  idle: { w: 1440, h: 900 },
  held: { w: 1440, h: 900, at: [0.5, 0.62] },
  hood: { w: 1440, h: 900, at: [0.66, 0.5] },
  polished: { w: 1440, h: 900, drag: rub, at: [0.68, 0.49] },
  worn2: { w: 1440, h: 900, dpr: 2, clip: close, at: [0.68, 0.49] },
  clean2: { w: 1440, h: 900, dpr: 2, clip: close, wear: 0, at: [0.68, 0.49] },
  rub2: { w: 1440, h: 900, dpr: 2, clip: close, drag: rub, at: [0.68, 0.49] },
  edge2: { w: 1440, h: 900, dpr: 2, clip: { x: 500, y: 240, width: 560, height: 300 }, at: [0.68, 0.49] },
  foot: { w: 1440, h: 900, clip: { x: 0, y: 840, width: 560, height: 60 } },
  wide: { w: 1920, h: 1000, at: [0.66, 0.5] },
  laptop: { w: 1180, h: 760, at: [0.68, 0.5] },
  tablet: { w: 768, h: 1024, touch: true },
  narrow: { w: 465, h: 910 },
  phone: { w: 375, h: 812, touch: true, dpr: 2 },
};
const spot = { candy: [0.6, 0.46], daylight: [0.42, 0.5], sunset: [0.5, 0.66] }[look];
all.held.at = spot;
const names = want.length ? want : Object.keys(all);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const name of names) {
  const s = all[name]; const t0 = Date.now();
  const page = await browser.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: s.dpr ?? 1, hasTouch: !!s.touch, isMobile: !!s.touch });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(name, m.type(), m.text().slice(0, 900)); });
  page.on('pageerror', (e) => console.log(name, 'pageerror', e.message));
  await page.goto(`http://localhost:5183/?look=${look}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('.bay')?.matches('.is-lit, .is-still'), null, { timeout: 30000 });
  const loaded = Date.now() - t0;
  const info = await page.evaluate(async (s) => {
    const b = window.__bay; await document.fonts.ready;
    b.visible = false; await new Promise(r => setTimeout(r, 60)); b.start = () => {};
    if (s.dpr) b.renderer.setPixelRatio(s.dpr), b.resize();
    if (s.wear !== undefined) b.uniforms.uWear.value = s.wear;
    const run = (n, dt = 0.4) => { for (let i = 0; i < n; i++) b.frame(dt); };
    run(6);
    if (s.drag) for (let i = 0; i < s.drag.length - 1; i++) for (let k = 0; k <= 5; k++) {
      const [a, c] = [s.drag[i], s.drag[i + 1]]; b.point(a[0] + (c[0] - a[0]) * k / 5, a[1] + (c[1] - a[1]) * k / 5, true); b.frame(0.03);
    }
    if (s.at) { b.point(s.at[0], s.at[1]); run(6); }
    return { overflowX: document.documentElement.scrollWidth - innerWidth, calls: b.renderer.info.render.calls };
  }, s);
  await page.evaluate(() => { const b = window.__bay; const loop = () => { b.frame(0); requestAnimationFrame(loop); }; loop(); });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${look}-${name}.png`, clip: s.clip, timeout: 40000 });
  console.log(name, 'load', loaded, 'total', Date.now() - t0, JSON.stringify(info));
  await page.close();
}
await browser.close();
