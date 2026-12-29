import type { Bay, BayEvents, BayOptions, Tell } from './bay';

type Listeners = { [K in keyof BayEvents]: (...args: BayEvents[K]) => void };
type Remote = Pick<Bay, 'begin' | 'show' | 'setStory' | 'move' | 'press' | 'lift' | 'resize'>;

/** Starts the 3D scene in a worker, or on the page where the browser cannot draw from one, and passes it the visitor's input. */
export function openBay(canvas: HTMLCanvasElement, host: HTMLElement, on: Listeners) {
  const small = matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  const url = small ? '/models/car-phone.glb' : '/models/car.glb';
  let send: <K extends keyof Remote>(name: K, ...args: Parameters<Remote[K]>) => void = () => {};
  let width = canvas.clientWidth, height = canvas.clientHeight;
  let begun = false, onScreen = true;
  const tell: Tell = (event, ...args) => (on[event] as (...a: unknown[]) => void)(...(args as unknown[]));
  const options = (): Omit<BayOptions, 'tell' | 'canvas'> => ({
    width, height, ratio: devicePixelRatio, small,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
  });

  const onPage = async () => {
    const { Bay } = await import('./bay');
    let bay: Bay;
    try { bay = new Bay({ ...options(), canvas, tell }); } catch (e) { return on.fail('webgl', String(e)); }
    send = (name, ...args) => (bay[name] as (...a: unknown[]) => void)(...args);
    if (import.meta.env.DEV) (window as unknown as { __bay: unknown }).__bay = bay;
    await bay.load(url).catch((e) => on.fail('load', String(e)));
  };

  const inWorker = () => {
    const worker = new Worker(new URL('./bay.worker.ts', import.meta.url), { type: 'module' });
    const surface = canvas.transferControlToOffscreen();
    worker.onmessage = ({ data }: MessageEvent<[keyof BayEvents, ...unknown[]]>) => {
      const [event, ...args] = data;
      // This browser can hand over a canvas but not draw 3D on it: start again on the page with a fresh one.
      if (event === 'fail' && args[0] === 'webgl') {
        worker.terminate();
        const fresh = canvas.cloneNode() as HTMLCanvasElement;
        canvas.replaceWith(fresh);
        watch.unobserve(canvas); watch.observe(fresh); seen.unobserve(canvas); seen.observe(fresh);
        canvas = fresh;
        void onPage();
      } else tell(event, ...(args as never));
    };
    worker.onerror = (e) => on.fail('load', e.message);
    send = (name, ...args) => worker.postMessage([name, ...args]);
    worker.postMessage(['open', { ...options(), canvas: surface }, url], [surface]);
  };

  const at = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  host.addEventListener('pointermove', (e) => send('move', ...at(e)), { passive: true });
  host.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('a, button')) send('press', ...at(e)); });
  const lift = () => send('lift');
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);

  const show = () => { if (begun) send('show', onScreen && !document.hidden); };
  const watch = new ResizeObserver(([e]) => { ({ width, height } = e.contentRect); send('resize', width, height); });
  const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; show(); });
  watch.observe(canvas);
  seen.observe(canvas);
  document.addEventListener('visibilitychange', show);

  // The capture tools reach into the scene, which only works when it runs on the page.
  const inspect = import.meta.env.DEV && new URLSearchParams(location.search).has('inline');
  if (!inspect && 'transferControlToOffscreen' in canvas && typeof Worker !== 'undefined') inWorker(); else void onPage();

  let told = -1;
  return {
    size: () => [width, height] as const,
    setStory(story: number) { if (Math.abs(story - told) > 1e-4) { told = story; send('setStory', story); } },
    begin(intro: boolean) { begun = true; send('begin', intro); show(); },
  };
}
