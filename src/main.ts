import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/bay.css';
import './styles/sections.css';
import { openBay } from './scene/open-bay';
import { setupArea } from './ui/area';
import { setupQuote } from './ui/quote';
import { setupSplit } from './ui/split';

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const bay = $('.bay'), hero = $('.hero'), lamp = $('.lamp'), nav = $('.nav'), dock = $('.dock');
const label = $('.lamp-label');
const canvas = $<HTMLCanvasElement>('#bay');
const steps = [...document.querySelectorAll<HTMLElement>('.step')];
const dark = [...document.querySelectorAll<HTMLElement>('.split, .reviews, .close')];

setupQuote($('.quote'));
setupSplit($('.split'));
setupArea($('.area'));

/** How far the visitor has scrolled through the work, 0 (hero) to 4 (handover). */
const readScroll = () => steps.reduce((n, el) => {
  const r = el.getBoundingClientRect();
  return n + Math.min(1, Math.max(0, (innerHeight * 0.62 - r.top) / r.height));
}, 0);

let scene: ReturnType<typeof openBay> | undefined;
let lastY = scrollY;
function onScroll() {
  const story = readScroll();
  scene?.setStory(story);
  bay.classList.toggle('in-work', story > 0.02);
  const y = scrollY, inBay = bay.getBoundingClientRect().bottom > 72;
  if (Math.abs(y - lastY) > 6) { nav.classList.toggle('is-away', y > lastY && y > 120); lastY = y; }
  const overDark = dark.some((el) => { const r = el.getBoundingClientRect(); return r.top <= 36 && r.bottom > 36; });
  nav.classList.toggle('is-light', inBay ? bay.classList.contains('is-light') : !overDark);
  nav.classList.toggle('is-dark', !inBay && overDark);
  dock.classList.toggle('is-up', y > innerHeight * 0.8);
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);

// A still of the car fades in if the 3D scene takes more than a moment. Then the scene takes over from it without the intro.
let stillShown = false;
$('.bay-view').addEventListener('animationstart', () => { stillShown = true; });

const startScene = () => {
  scene = openBay(canvas, hero, {
    ready() {
      scene!.begin(!stillShown);
      bay.classList.add('is-lit');
      onScroll();
    },
    polish(done) { label.textContent = done > 0.97 ? 'Every swirl gone' : `${Math.max(1, Math.round(done * 100))}% corrected`; },
    lights(on) { bay.classList.toggle('is-light', on); onScroll(); },
    lamp(x, y, onPaint, pressed) {
      const [w, h] = scene!.size();
      lamp.style.transform = `translate3d(${x * w}px, ${y * h}px, 0)`;
      lamp.classList.toggle('is-on', onPaint);
      lamp.classList.toggle('is-left', x * w > w - 190);
      lamp.classList.toggle('is-pressed', pressed && onPaint);
      bay.classList.toggle('on-paint', onPaint);
    },
    fail(why, detail) {
      console.warn(`3D bay unavailable (${why}), showing the still instead.`, detail);
      bay.classList.remove('is-lit', 'is-light', 'on-paint');
      bay.classList.add('is-still');
      onScroll();
    },
  });
};

// Wait for the first paint before measuring anything or starting the scene, so the words are up as early as possible.
requestAnimationFrame(() => setTimeout(() => {
  onScroll();
  // Visitors who asked their browser to save data keep the still and skip the 3D model.
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) bay.classList.add('is-still');
  else startScene();
}));
