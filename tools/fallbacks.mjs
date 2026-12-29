// node tools/fallbacks.mjs [url] [outDir]   What visitors get when the browser or the network cannot run the 3D scene as planned.
import { chromium } from 'playwright-core'; const [url = 'http://localhost:5184/', out] = process.argv.slice(2);
const gpu = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), none = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu', '--disable-3d-apis'] });
let bad = 0; const shows = { scene: '.bay.is-lit:not(.is-still)', still: '.bay.is-still:not(.is-lit)' };
const run = async (name, want, { b = gpu, before, after, ...o } = {}) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 }, ...o }); const errors = []; p.on('pageerror', (e) => errors.push(e.message)); await before?.(p); await p.goto(url);
  let ok = true; if (want) ok = await p.waitForSelector(shows[want], { timeout: 20000, state: 'attached' }).then(() => true, () => false); if (after) ok = ok && await after(p); await p.waitForTimeout(want ? 700 : 300);
  if (out) await p.screenshot({ path: `${out}/fb-${name.replace(/\W+/g, '-')}.png` }); if (!ok || errors.length) bad++;
  console.log(ok && !errors.length ? 'ok  ' : 'FAIL', name, errors.join(' | ')); await p.close();
};
const drawsStill = (p) => p.evaluate(() => { const c = getComputedStyle(document.querySelector('.bay-view'), '::before'); return c.backgroundImage.includes('bay-') && +c.opacity === 1; });
await Promise.all([
  run('no WebGL', 'still', { b: none, after: drawsStill }),
  run('no scripts', '', { javaScriptEnabled: false }),
  run('model missing', 'still', { before: (p) => p.route('**/car*.glb', (r) => r.fulfill({ status: 404, body: '' })), after: drawsStill }),
  run('data saver', 'still', { before: (p) => p.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true } })), after: async (p) => await drawsStill(p) && p.evaluate(() => !performance.getEntriesByType('resource').some((r) => /glb|bay-/.test(r.name) && !/webp/.test(r.name))) }),
]);
const noHandover = (p) => p.addInitScript(() => { delete HTMLCanvasElement.prototype.transferControlToOffscreen; });
await run('older browser, scene runs on the page', 'scene', { before: noHandover });
await run('worker without WebGL, scene moves to the page', 'scene', { before: (p) => p.route('**/bay.worker*', (r) => r.fulfill({ contentType: 'text/javascript', body: "addEventListener('message', (e) => e.data[0] === 'open' && postMessage(['fail', 'webgl', 'pretend']))" })) });
await run('graphics driver resets', 'scene', { before: noHandover, after: (p) => p.evaluate(() => { const c = document.querySelector('#bay'); (c.getContext('webgl2')).getExtension('WEBGL_lose_context').loseContext(); return new Promise((r) => setTimeout(() => r(document.querySelector('.bay').matches('.is-still:not(.is-lit)')), 400)); }) });
await run('less motion', 'scene', { reducedMotion: 'reduce' });
await gpu.close(); await none.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
