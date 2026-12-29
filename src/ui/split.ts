/** Before and after, divided by a strip of tape you can drag, click or move with the arrow keys. */
export function setupSplit(root: HTMLElement) {
  const frame = root.querySelector<HTMLElement>('.split-frame')!;
  const range = root.querySelector<HTMLInputElement>('.split-range')!;
  const before = frame.querySelector<HTMLImageElement>('.split-before')!;
  const after = frame.querySelector<HTMLImageElement>('img:not(.split-before)')!;
  const place = (v: number) => frame.style.setProperty('--cut', `${v}%`);
  range.addEventListener('input', () => place(+range.value));
  const seek = (e: PointerEvent) => {
    const r = frame.getBoundingClientRect();
    range.value = String(Math.min(98, Math.max(2, ((e.clientX - r.left) / r.width) * 100)));
    place(+range.value);
  };
  frame.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    frame.setPointerCapture(e.pointerId);
    range.focus({ preventScroll: true });
    seek(e);
  });
  frame.addEventListener('pointermove', (e) => { if (frame.hasPointerCapture(e.pointerId)) seek(e); });

  const radios = [...root.querySelectorAll<HTMLInputElement>('[name="job"]')];
  const kept = new Map<string, HTMLImageElement[]>();
  const pair = (id: string) => {
    if (!kept.has(id)) kept.set(id, ['before', 'after'].map((side) => Object.assign(new Image(), { src: `/img/pair-${id}-${side}.webp` })));
    return kept.get(id)!;
  };
  // Fetch the other pairs shortly before the section arrives, so switching is instant.
  new IntersectionObserver((seen, watch) => {
    if (!seen.some((e) => e.isIntersecting)) return;
    watch.disconnect();
    radios.forEach((r) => pair(r.value));
  }, { rootMargin: '600px' }).observe(root);

  radios.forEach((radio) => radio.addEventListener('change', async () => {
    const next = pair(radio.value);
    await Promise.allSettled(next.map((i) => i.decode()));
    if (!radio.checked) return;
    before.src = next[0].src; after.src = next[1].src;
    before.alt = radio.dataset.before!; after.alt = radio.dataset.after!;
    root.querySelector('.split-note')!.textContent = radio.dataset.note!;
  }));
}
