// Renders the fallback stills from the live scene.
import { chromium } from 'playwright-core'; import sharp from 'sharp';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [name, w, h, touch] of [['wide', 1600, 900, false], ['tall', 430, 900, true]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  await p.goto('http://localhost:5183/?inline'); await p.waitForFunction(() => document.querySelector('.bay.is-lit'), null, { timeout: 15000 });
  const url = await p.evaluate(async () => { const x = window.__bay; x.visible = false; await new Promise(r => setTimeout(r, 60)); x.start = () => {}; for (let i = 0; i < 8; i++) x.frame(.4); return x.renderer.domElement.toDataURL('image/png'); });
  const info = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 80 }).toFile(`public/img/bay-${name}.webp`); console.log(name, info.width, info.height, (info.size / 1024 | 0) + 'KB'); await p.close();
}
await b.close();
