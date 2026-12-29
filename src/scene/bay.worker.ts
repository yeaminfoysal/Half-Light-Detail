import { Bay, type BayOptions, type Tell } from './bay';

/** Runs the whole 3D scene off the page's own thread, so scrolling and buttons never wait for it. */
export type Order = ['open', Omit<BayOptions, 'tell'>, string] | [keyof Bay, ...unknown[]];

const tell: Tell = (event, ...args) => postMessage([event, ...args]);
let bay: Bay | undefined;

addEventListener('message', ({ data }: MessageEvent<Order>) => {
  if (data[0] === 'open') {
    const [, options, url] = data as Extract<Order, ['open', ...unknown[]]>;
    try { bay = new Bay({ ...options, tell }); } catch (e) { tell('fail', 'webgl', String(e)); return; }
    bay.load(url).catch((e) => tell('fail', 'load', String(e)));
  } else {
    const [name, ...args] = data as [keyof Bay, ...unknown[]];
    (bay?.[name] as ((...a: unknown[]) => void) | undefined)?.apply(bay, args);
  }
});
