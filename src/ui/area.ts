import { towns, townFor } from '../data/site';

export function setupArea(root: HTMLElement) {
  const form = root.querySelector<HTMLFormElement>('.zip')!;
  const input = form.querySelector('input')!;
  const answer = root.querySelector<HTMLElement>('.zip-answer')!;
  const NS = 'http://www.w3.org/2000/svg';
  const layer = root.querySelector<SVGGElement>('.map-towns')!;
  const dots = new Map<string, SVGGElement>();
  for (const [name, { at: [x, y], label }] of Object.entries(towns)) {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', `translate(${x * 10} ${-y * 10})`);
    const dot = document.createElementNS(NS, 'circle'), text = document.createElementNS(NS, 'text');
    dot.setAttribute('r', name === 'Scottsdale' ? '7' : '4.5');
    text.setAttribute('x', label === 'left' ? '-12' : label === 'above' ? '0' : '12');
    text.setAttribute('y', label === 'above' ? '-12' : '5');
    text.setAttribute('text-anchor', label === 'left' ? 'end' : label === 'above' ? 'middle' : 'start'); text.textContent = name;
    g.append(dot, text);
    layer.append(g);
    dots.set(name, g);
  }
  const show = (html: [string, string], town?: string) => {
    answer.querySelector('h3')!.textContent = html[0];
    answer.querySelector('p')!.textContent = html[1];
    dots.forEach((g, name) => g.classList.toggle('is-here', name === town));
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const zip = input.value.trim();
    const valid = /^\d{5}$/.test(zip);
    input.setAttribute('aria-invalid', String(!valid));
    if (!valid) { show(['That ZIP looks short.', 'Enter all five digits, for example 85255.']); input.focus(); return; }
    const town = townFor(zip);
    if (!town) return show(['That one is outside our loop.', 'We do not drive that far, but you can drop the car at the studio. We keep it indoors overnight.']);
    const { fee } = towns[town];
    show([`Yes, we come to ${town}.`, `${fee ? `A driveway visit adds $${fee}` : 'A driveway visit costs nothing extra'}. We bring our own water and power. Ceramic coatings are done at the studio, where the air is clean.`], town);
  });
}
