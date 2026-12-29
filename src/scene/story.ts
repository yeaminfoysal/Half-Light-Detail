import { MathUtils } from 'three';

/** Camera on a cylinder around the car: angle, distance and height, plus what it looks at and how far the picture is shifted. */
export interface Shot { yaw: number; dist: number; height: number; look: [number, number, number]; shift: [number, number] }

/** One shot per beat: hero, correction, ceramic, interior, lights on. */
export const shots: Record<'wide' | 'tall', Shot[]> = {
  wide: [
    { yaw: -0.43, dist: 7.25, height: 1.5, look: [0.05, 0.54, 0.5], shift: [-0.195, 0.005] },
    { yaw: -0.86, dist: 7.3, height: 1.85, look: [0, 0.5, 0.35], shift: [-0.215, 0] },
    { yaw: -0.36, dist: 4.35, height: 1.62, look: [-0.38, 0.7, 1.55], shift: [-0.24, 0] },
    { yaw: -1.75, dist: 3.15, height: 1.3, look: [0, 0.6, 0.15], shift: [-0.22, 0] },
    { yaw: -0.62, dist: 8.6, height: 1.45, look: [0, 0.5, 0.15], shift: [-0.17, -0.02] },
  ],
  tall: [
    { yaw: -0.5, dist: 9.6, height: 1.55, look: [0, 0.52, 0.4], shift: [0.06, 0.225] },
    { yaw: -0.8, dist: 10, height: 2.1, look: [0, 0.5, 0.2], shift: [0, 0.2] },
    { yaw: -0.36, dist: 5.4, height: 1.9, look: [-0.38, 0.72, 1.5], shift: [0, 0.2] },
    { yaw: -1.72, dist: 3.9, height: 1.35, look: [0.1, 0.62, 0.1], shift: [0, 0.2] },
    { yaw: -0.62, dist: 11.6, height: 1.7, look: [0, 0.5, 0.15], shift: [0, 0.2] },
  ],
};

const span = (s: number, from: number, to: number) => MathUtils.clamp((s - from) / (to - from), 0, 1);
const ease = (t: number) => t * t * (3 - 2 * t);

/** Everything the scene shows at scroll position s, where 0 is the hero and 4 is the handover. */
export function readStory(s: number) {
  const correct = span(s, 0.3, 0.92);
  return {
    correct,
    beads: ease(span(s, 1.26, 1.5)),
    dry: span(s, 1.74, 2.02),
    door: ease(span(s, 2.14, 2.5)) - ease(span(s, 3.02, 3.24)),
    cabin: ease(span(s, 2.2, 2.5)) - ease(span(s, 3.0, 3.2)),
    lit: s > 3.3,
  };
}

export function readShot(list: Shot[], s: number): Shot {
  const i = Math.min(Math.floor(s), list.length - 2);
  const t = ease(span(s - i, 0, 0.36));
  const a = list[i], b = list[i + 1], mix = (x: number, y: number) => x + (y - x) * t;
  return {
    yaw: mix(a.yaw, b.yaw), dist: mix(a.dist, b.dist), height: mix(a.height, b.height),
    look: [0, 1, 2].map((k) => mix(a.look[k], b.look[k])) as Shot['look'],
    shift: [mix(a.shift[0], b.shift[0]), mix(a.shift[1], b.shift[1])],
  };
}
