import '@fontsource/anton/latin-400.css';
import '@fontsource/shrikhand/latin-400.css';
import '@fontsource-variable/bodoni-moda/wght-italic.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/familjen-grotesk';
import './styles/tokens.css';
import './styles/base.css';
import './styles/hero.css';
import { looks, type LookId } from './scene/looks';

const id = document.documentElement.dataset.look as LookId;
document.querySelector(`.looks [data-id="${id}"]`)?.setAttribute('aria-current', 'true');

const bay = document.querySelector<HTMLElement>('.bay')!;
const canvas = document.querySelector<HTMLCanvasElement>('#bay')!;
const lamp = document.querySelector<HTMLElement>('.lamp')!;

async function openBay() {
  const { Bay } = await import('./scene/bay');
  const scene = new Bay({
    canvas,
    host: bay,
    look: looks[id],
    onReady: () => bay.classList.add('is-lit'),
    onHorizon: (y) => bay.style.setProperty('--horizon', `${y.toFixed(1)}px`),
    onFirstPolish: () => lamp.classList.add('is-learned'),
    onLamp: (x, y, onPaint, pressed, held) => {
      lamp.style.transform = `translate3d(${x * canvas.clientWidth}px, ${y * canvas.clientHeight}px, 0)`;
      lamp.classList.toggle('is-on', onPaint);
      lamp.classList.toggle('is-left', x * canvas.clientWidth > canvas.clientWidth - 190);
      lamp.classList.toggle('is-pressed', pressed && onPaint);
      bay.classList.toggle('on-paint', onPaint);
      bay.classList.toggle('is-held', held);
    },
  });
  if (import.meta.env.DEV) (window as unknown as { __bay: unknown }).__bay = scene;
  await scene.load('/models/car.glb');
}

openBay().catch((err) => {
  console.warn('3D bay unavailable, showing the still instead.', err);
  bay.classList.add('is-still');
});
