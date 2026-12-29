// node tools/pairs.mjs   Renders the before/after pairs from the live scene: same camera and lamp, worn paint then finished paint.
import { chromium } from 'playwright-core'; import sharp from 'sharp';
const cars = {
  black: { color: '#0a0b0d', metal: 0.5, cam: [-2.1, 1.5, 4.7], look: [-0.35, 0.62, 1.5], at: [0.46, 0.56] },
  red: { color: '#a30d0a', metal: 0.55, cam: [-4.6, 1.5, 1.9], look: [-0.6, 0.6, 0.1], at: [0.5, 0.56] },
  blue: { color: '#0a2a8c', metal: 0.6, cam: [-3.9, 1.6, -3.3], look: [-0.45, 0.62, -0.75], at: [0.47, 0.5] },
};
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
await p.goto('http://localhost:5183/'); await p.waitForFunction(() => document.querySelector('.bay.is-lit'), null, { timeout: 25000 });
await p.evaluate(async () => { const x = window.__bay; x.visible = false; await new Promise(r => setTimeout(r, 80)); x.start = () => {}; for (let i = 0; i < 6; i++) x.frame(.4); });
for (const [id, c] of Object.entries(cars)) for (const [side, wear] of [['before', 1], ['after', 0]]) {
  const url = await p.evaluate(([c, wear]) => {
    const x = window.__bay;
    x.frameCamera = () => { x.camera.clearViewOffset(); x.camera.position.set(...c.cam); x.camera.lookAt(...c.look); };
    for (const m of x.car.painted) if (/^Paint 1/.test(m.material.name)) { m.material.color.set(c.color); m.material.metalness = c.metal; }
    x.uniforms.uWear.value = wear; x.time = 10; x.point(...c.at); for (let i = 0; i < 14; i++) { x.point(...c.at); x.frame(.2); }
    return x.renderer.domElement.toDataURL('image/png');
  }, [c, wear]);
  const i = await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(1600, 900).webp({ quality: 84 }).toFile(`public/img/pair-${id}-${side}.webp`);
  console.log(id, side, (i.size / 1024 | 0) + 'KB');
}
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
