// node tools/sections.mjs <outDir> <width> <tag>   Captures every section below the 3D story.
import { chromium } from 'playwright-core'; const [out, w, tag] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await b.newPage({ viewport: { width: +w, height: +w < 700 ? 812 : 900 }, deviceScaleFactor: 1, hasTouch: +w < 700, isMobile: +w < 700, reducedMotion: 'reduce' });
p.on('pageerror', (e) => console.log('pageerror', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)));
await p.route('**/car*.glb', (r) => r.abort()); // the 3D scene is captured elsewhere
await p.goto('http://localhost:5183/'); await p.addStyleTag({ content: '.nav,.dock{display:none!important}*{transition:none!important}' });
await p.evaluate(async () => { document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }); await document.fonts.ready; await Promise.allSettled([...document.images].map((i) => i.decode())); });
for (const s of ['pricing', 'split', 'process', 'reviews', 'area', 'faq', 'close', 'foot']) await p.locator(`.${s}`).first().screenshot({ path: `${out}/${tag}-${s}.png` });
console.log(tag, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); await b.close();
