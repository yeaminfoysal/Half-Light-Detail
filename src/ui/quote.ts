import { extras, packages, sizeNames, sizes, townFor, type PackageId, type SizeId } from '../data/site';

/* Side views share the same corner order, so one can bend into the next. */
interface Shape { body: number[][]; glass: number[][]; pillar: number[]; wheels: number[] }
const shapes: Record<SizeId, Shape> = {
  coupe: { body: [[74, 160], [50, 152], [44, 118], [60, 91], [128, 82], [226, 48], [304, 40], [366, 48], [462, 92], [548, 101], [592, 114], [604, 134], [598, 153], [566, 160]], glass: [[186, 83], [252, 56], [360, 56], [440, 92]], pillar: [286, 55, 274, 87], wheels: [140, 152, 34, 494] },
  sedan: { body: [[70, 160], [44, 152], [38, 118], [50, 92], [146, 84], [214, 42], [300, 32], [374, 40], [454, 86], [542, 96], [590, 110], [604, 132], [598, 152], [562, 160]], glass: [[164, 84], [224, 51], [368, 49], [438, 86]], pillar: [300, 47, 298, 86], wheels: [134, 152, 34, 494] },
  suv: { body: [[66, 156], [42, 148], [38, 106], [40, 76], [52, 54], [80, 22], [236, 15], [378, 22], [450, 73], [546, 81], [592, 95], [604, 124], [598, 149], [560, 156]], glass: [[72, 68], [96, 35], [370, 34], [434, 74]], pillar: [250, 32, 250, 72], wheels: [132, 148, 39, 496] },
  truck: { body: [[50, 154], [28, 146], [24, 110], [26, 80], [236, 80], [246, 26], [312, 19], [388, 26], [450, 75], [554, 82], [602, 95], [614, 124], [608, 147], [568, 154]], glass: [[256, 74], [264, 38], [380, 37], [434, 76]], pillar: [330, 35, 330, 75], wheels: [118, 148, 40, 502] },
};
const outline = (pts: number[][], r: number) => pts.map((p, i) => {
  const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length];
  const toward = (q: number[]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); const k = Math.min(r, l * 0.48) / l; return `${(p[0] + (q[0] - p[0]) * k).toFixed(1)} ${(p[1] + (q[1] - p[1]) * k).toFixed(1)}`; };
  return `${i ? 'L' : 'M'}${toward(a)}Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${toward(b)}`;
}).join('') + 'Z';
const flat = (s: Shape) => [...s.body.flat(), ...s.glass.flat(), ...s.pillar, ...s.wheels];
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function tween(from: number[], to: number[], ms: number, draw: (v: number[]) => void) {
  let raf = 0;
  const t0 = performance.now();
  const tick = (now: number) => {
    const t = calm ? 1 : Math.min(1, (now - t0) / ms), k = 1 - (1 - t) ** 4;
    draw(from.map((a, i) => a + (to[i] - a) * k));
    if (t < 1) raf = requestAnimationFrame(tick);
  };
  tick(t0);
  return () => cancelAnimationFrame(raf);
}

export function setupQuote(root: HTMLElement) {
  const $ = <T extends Element>(q: string) => root.querySelector<T>(q)!;
  const picker = $<HTMLFormElement>('.picker'), form = $<HTMLFormElement>('.request');
  const [body, glass, pillar, wheelA, wheelB] = ['.car-body', '.car-glass', '.car-pillar', '.wheel-a', '.wheel-b'].map((q) => $<SVGElement>(q));
  let drawn = flat(shapes.sedan), shown = 0;
  let stopCar = () => {}, stopTotal = () => {};

  const drawCar = (v: number[]) => {
    drawn = v;
    const pair = (from: number, n: number) => Array.from({ length: n }, (_, i) => [v[from + i * 2], v[from + i * 2 + 1]]);
    body.setAttribute('d', outline(pair(0, 14), 22));
    glass.setAttribute('d', outline(pair(28, 4), 9));
    pillar.setAttribute('d', `M${v[36]} ${v[37]}L${v[38]} ${v[39]}`);
    const [ax, y, r, bx] = v.slice(40);
    for (const [w, x] of [[wheelA, ax], [wheelB, bx]] as const) w.setAttribute('transform', `translate(${x} ${y}) scale(${r / 34})`);
  };

  const read = () => {
    const data = new FormData(picker);
    const size = data.get('size') as SizeId, pack = data.get('package') as PackageId;
    const picked = data.getAll('extra').map((id) => extras[id as string]);
    return {
      size, pack, picked,
      total: packages[pack].price[size] + picked.reduce((n, x) => n + x.price, 0),
      hours: packages[pack].hours[size] + picked.reduce((n, x) => n + x.hours, 0),
    };
  };

  const render = () => {
    const q = read();
    root.querySelectorAll<HTMLElement>('[data-price]').forEach((el) => { el.textContent = usd(packages[el.dataset.price as PackageId].price[q.size]); });
    const rows: [string, number][] = [[`${packages[q.pack].name}, ${sizeNames[q.size]}`, packages[q.pack].price[q.size]], ...q.picked.map((x): [string, number] => [x.name, x.price])];
    $('.lines').replaceChildren(...rows.map(([name, price]) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('span'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: usd(price) }));
      return li;
    }));
    const days = Math.ceil(q.hours / 8);
    $('.ready').textContent = q.hours <= 8 ? `Ready the same day, about ${q.hours} hours` : `Ready in ${days} days`;
    $('.total-sr').textContent = `Estimated total ${usd(q.total)}`;
    stopTotal();
    stopTotal = tween([shown], [q.total], 500, ([n]) => { shown = n; $('.total').textContent = usd(n); });
    stopCar();
    stopCar = tween(drawn, flat(shapes[q.size]), 650, drawCar);
  };
  picker.addEventListener('change', render);
  picker.addEventListener('submit', (e) => e.preventDefault());
  drawCar(drawn);
  shown = read().total;
  render();

  const checks: Record<string, (v: string) => string> = {
    name: (v) => (v.trim() ? '' : 'Enter your name so we know who to ask for.'),
    phone: (v) => (/^1?\d{10}$/.test(v.replace(/\D/g, '')) ? '' : 'Enter a 10-digit US phone number.'),
    zip: (v) => (/^\d{5}$/.test(v.trim()) ? '' : 'Enter a 5-digit ZIP code.'),
  };
  const check = (field: HTMLInputElement) => {
    const problem = checks[field.name]?.(field.value) ?? '';
    field.setAttribute('aria-invalid', String(!!problem));
    form.querySelector(`#${field.name}-error`)!.textContent = problem;
    return !problem;
  };
  const fields = [...form.querySelectorAll<HTMLInputElement>('input')];
  fields.forEach((f) => f.addEventListener('input', () => { if (f.getAttribute('aria-invalid') === 'true') check(f); }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const bad = fields.filter((f) => !check(f));
    if (bad.length) { bad[0].focus(); return; }
    const data = new FormData(form), q = read();
    const town = townFor(String(data.get('zip')).trim());
    const done = $<HTMLElement>('.sent');
    done.querySelector('h3')!.textContent = `Got it, ${String(data.get('name')).trim().split(/\s+/)[0]}.`;
    done.querySelector('p')!.textContent = `${packages[q.pack].name} for your ${q.size === 'suv' ? 'SUV' : q.size}, ${usd(q.total)}, ${String(data.get('day')).toLowerCase()}${town ? ` in ${town}` : ''}. We would text ${data.get('phone')} to confirm the time.`;
    form.hidden = true;
    done.hidden = false;
    done.focus();
  });
  $('.again').addEventListener('click', () => { $<HTMLElement>('.sent').hidden = true; form.hidden = false; fields[0].focus(); });
  return sizes.length;
}
