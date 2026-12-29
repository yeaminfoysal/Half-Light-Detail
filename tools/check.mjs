// node tools/check.mjs   Exercises the page the way a visitor would and reports anything wrong.
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: 1280, height: 850 }, reducedMotion: 'reduce' });
let bad = 0; const ok = (name, pass, note = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, note); };
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
await p.route('**/car*.glb', (r) => r.abort()); await p.goto('http://localhost:5183/'); await p.waitForSelector('.bay.is-still');
const site = await p.evaluate(async () => { const m = await import('/src/data/site.ts'); return { sizes: m.sizes, packages: m.packages, extras: m.extras }; });
const money = (n) => `$${n.toLocaleString('en-US')}`; let wrong = 0, n = 0; const ex = Object.keys(site.extras);
for (const size of site.sizes) for (const [id, pack] of Object.entries(site.packages)) for (let bits = 0; bits < 2 ** ex.length; bits++) {
  const got = await p.evaluate(([size, id, on]) => {
    const f = document.querySelector('.picker'); f.querySelector(`[name=size][value=${size}]`).checked = true; f.querySelector(`[name=package][value=${id}]`).checked = true;
    f.querySelectorAll('[name=extra]').forEach((x) => { x.checked = on.includes(x.value); }); f.dispatchEvent(new Event('change')); return [document.querySelector('.total').textContent, document.querySelector('.lines').children.length];
  }, [size, id, ex.filter((_, i) => bits & (1 << i))]);
  const on = ex.filter((_, i) => bits & (1 << i)); n++; if (got[0] !== money(pack.price[size] + on.reduce((t, x) => t + site.extras[x].price, 0)) || got[1] !== on.length + 1) wrong++;
}
ok(`every price combination (${n})`, wrong === 0, wrong ? `${wrong} wrong` : '');
await p.click('.request .btn'); ok('empty form is refused', (await p.locator('.request .error:not(:empty)').count()) === 3 && await p.evaluate(() => document.activeElement.id === 'name'));
await p.fill('#name', 'Sam Rivera'); await p.fill('#phone', '480 555'); await p.fill('#zip', '85255'); await p.keyboard.press('Enter');
ok('short phone number is refused', (await p.textContent('#phone-error')).includes('10-digit') && await p.isVisible('.request'));
await p.fill('#phone', '(480) 555-0142'); await p.keyboard.press('Enter'); ok('good form is confirmed', await p.isVisible('.sent') && !(await p.isVisible('.request')), await p.textContent('.sent p'));
await p.click('.again'); ok('can go back and change it', await p.isVisible('.request'));
for (const [zip, want] of [['85255', 'Scottsdale'], ['85281', 'Tempe'], ['85224', 'Chandler'], ['10001', 'outside'], ['852', 'short']]) { await p.fill('#area-zip', zip); await p.click('.zip .btn'); const t = await p.textContent('.zip-answer'); ok(`ZIP ${zip}`, t.includes(want), t.slice(0, 60)); }
const cut = () => p.evaluate(() => document.querySelector('.split-frame').style.getPropertyValue('--cut')); const frame = p.locator('.split-frame'); await frame.scrollIntoViewIfNeeded(); const r = await frame.boundingBox();
await p.mouse.move(r.x + r.width / 2, r.y + 200); await p.mouse.down(); await p.mouse.move(r.x + r.width * 0.25, r.y + 210, { steps: 5 }); await p.mouse.up(); const a = await cut(); ok('tape drags', Math.abs(parseFloat(a) - 25) < 1.5, a);
await p.keyboard.press('ArrowRight'); ok('tape moves with arrow keys', parseFloat(await cut()) > parseFloat(a), await cut());
const shows = (id) => p.waitForFunction((id) => [...document.querySelectorAll('.split-frame img')].every((i) => i.src.includes(`pair-${id}-${i.classList.contains('split-before') ? 'before' : 'after'}`) && i.complete && i.naturalWidth) && document.querySelector('.split-note').textContent === document.querySelector(`[name=job][value=${id}]`).dataset.note, id, { timeout: 4000 }).then(() => true, () => false);
for (const id of ['suv', 'interior', 'truck']) { await p.locator(`[name=job][value=${id}]`).check({ force: true }); ok(`${id} shows its own before and after, on the right sides`, await shows(id)); }
await p.locator('summary').first().focus(); await p.keyboard.press('Enter'); ok('FAQ opens by keyboard', await p.locator('details').first().evaluate((d) => d.open));
ok('every in-page link has a target', await p.evaluate(() => [...document.querySelectorAll('a[href^="#"]')].every((x) => document.querySelector(x.getAttribute('href')))));
ok('every field has a label', await p.evaluate(() => [...document.querySelectorAll('input,select')].every((x) => x.labels?.length || x.ariaLabel)));
// Contrast of all visible text against the nearest solid background.
ok('text contrast', ...(await p.evaluate(() => {
  const rgb = (c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }; const low = new Set();
  for (const el of document.querySelectorAll('main *, footer *, header *')) { if (![...el.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) || !el.checkVisibility() || el.closest('svg,.split-frame,.lamp,.vh')) continue;
    let q = el, bg = [0, 0, 0, 0]; while (q && bg[3] < 250) { bg = rgb(getComputedStyle(q).backgroundColor); q = q.parentElement; } const s = getComputedStyle(el), A = lum(rgb(s.color)), B = lum(bg); const c = (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); const big = parseFloat(s.fontSize) >= 24;
    if (c < (big ? 3 : 4.5)) low.add(`${el.className || el.tagName} ${c.toFixed(2)}`); } return [low.size === 0, [...low].slice(0, 8).join(' | ')]; })));
ok('no page errors', errors.length === 0, errors.join(' | ')); await b.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
