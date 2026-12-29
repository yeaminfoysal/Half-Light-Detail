// Real frame pacing while the pointer moves across the paint.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [n, w, h, dpr] of (process.argv[2] === 'hd' ? [['1920x1080', 1920, 1080, 1]] : [['1440x900', 1440, 900, 1]])) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  p.on('pageerror', (e) => console.log(e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 500)); });
  await p.goto('http://localhost:5183/'); await p.waitForFunction(() => document.querySelector('.bay.is-lit'), null, { timeout: 12000 });
  await p.waitForTimeout(1500);
  const sample = () => p.evaluate(() => new Promise((done) => { const d = []; let last = performance.now(); const t0 = last; const f = (t) => { d.push(t - last); last = t; if (t - t0 < 3000) requestAnimationFrame(f); else { d.sort((a, b) => a - b); done({ fps: Math.round(1000 * d.length / d.reduce((a, b) => a + b)), p95: +d[Math.floor(d.length * .95)].toFixed(1), ratio: +window.__bay.renderer.getPixelRatio().toFixed(2) }); } }; requestAnimationFrame(f); }));
  const first = sample(); for (let i = 0; i < 40; i++) { await p.mouse.move(w * (.6 + .15 * Math.sin(i / 5)), h * (.5 + .06 * Math.cos(i / 4))); await p.waitForTimeout(40); }
  console.log(n, 'early', JSON.stringify(await first)); await p.waitForTimeout(2500); console.log(n, 'settled', JSON.stringify(await sample()));
  await p.close();
}
await b.close();
