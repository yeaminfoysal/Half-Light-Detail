// node tools/close.mjs   Renders the closing picture from the live 3D scene. The before/after photos come from tools/wear.py.
import { chromium } from 'playwright-core'; import sharp from 'sharp';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5183/?inline'); await p.waitForFunction(() => document.querySelector('.bay.is-lit'), null, { timeout: 25000 });
await p.evaluate(async () => { const x = window.__bay; x.visible = false; await new Promise(r => setTimeout(r, 80)); x.start = () => {}; for (let i = 0; i < 6; i++) x.frame(.4); });
// Closing picture: the finished green car leaving, with room for the headline on the left.
await p.setViewportSize({ width: 1800, height: 900 }); await p.waitForTimeout(200);
const url = await p.evaluate(() => {
  const x = window.__bay; x.resize();
  x.frameCamera = () => { x.camera.setViewOffset(1800, 900, -1800 * 0.2, 0, 1800, 900); x.camera.position.set(-3.9, 1.35, -5.6); x.camera.lookAt(0, 0.55, -0.3); };
  for (const m of x.car.painted) if (/^Paint 1/.test(m.material.name)) { m.material.color.set('#0c5a42'); m.material.metalness = 0.72; }
  x.uniforms.uWear.value = 0; for (let i = 0; i < 10; i++) { x.point(0.02, 0.02); x.frame(.2); }
  return x.renderer.domElement.toDataURL('image/png');
});
await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(1800, 900).webp({ quality: 82 }).toFile('public/img/close.webp');
await b.close();
