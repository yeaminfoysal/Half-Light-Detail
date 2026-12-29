export type LookId = 'candy' | 'daylight' | 'sunset';

/** x, y, z, width, height, brightness, colour. Every panel faces the car. */
type Panel = [number, number, number, number, number, number, string];

export interface Look {
  paint: string;
  metal: number;
  rough: number;
  /** Brightness of the scratches under the lamp. Pale or vivid paint needs more. */
  swirl: number;
  trim: string;
  leather: string;
  caliper: string;
  lamp: string;
  exposure: number;
  /** What the paint reflects: ground, horizon and top of the room, then the lights in it. */
  room: { ground: string; horizon: string; top: string; level: number; tubes: [number, number, string][]; panels: Panel[] };
  floor: { shadow: string; depth: number; mirror: number };
  /** How far the room lights drop while the visitor holds the lamp on the paint. */
  dim: number;
  wide: View;
  tall: View;
  /** Centre and reach of the idle lamp sweep, in car space. */
  sweep: { at: [number, number, number]; reach: [number, number, number] };
}

interface View { yaw: number; dist: number; height: number; look: [number, number, number]; shift: [number, number] }

export const looks: Record<LookId, Look> = {
  candy: {
    paint: '#ff1a0a', metal: 0.62, rough: 0.3, swirl: 7, trim: '#2a0305', leather: '#ffc2d4', caliper: '#ffc2d4', lamp: '#fff0ee', exposure: 1.05,
    room: {
      ground: '#3d0202', horizon: '#ff2a10', top: '#b30f04', level: 0.62,
      tubes: [[-1.5, 17, '#fff3f0'], [1.5, 17, '#fff3f0'], [-4.4, 7, '#ffd9e2'], [4.4, 7, '#ffd9e2']],
      panels: [[-7, 1.4, 1, 7, 0.9, 3.4, '#ffd2dc'], [7, 1.4, 0, 7, 0.9, 2.6, '#ffd2dc'], [0, 2.6, -8, 5, 0.4, 3, '#ffffff'], [0, 1, 9, 9, 1.2, 1.5, '#ff8a70']],
    },
    floor: { shadow: '#4a0402', depth: 0.9, mirror: 0.34 },
    dim: 0.5,
    wide: { yaw: -0.52, dist: 7.7, height: 1.15, look: [0, 0.62, 0.1], shift: [0, 0.012] },
    tall: { yaw: -0.5, dist: 10.6, height: 1.5, look: [0, 0.5, 0.35], shift: [0.03, 0.035] },
    sweep: { at: [-0.42, 0.74, 1.55], reach: [0.46, 0, 0.42] },
  },
  daylight: {
    paint: '#0a2fe0', metal: 0.55, rough: 0.32, swirl: 5, trim: '#07090f', leather: '#e9e4d8', caliper: '#ffd400', lamp: '#fffaf0', exposure: 1.0,
    room: {
      ground: '#8f9099', horizon: '#c9ccd6', top: '#8d95a8', level: 0.42,
      tubes: [[-1.5, 15, '#ffffff'], [1.5, 15, '#ffffff'], [-4.4, 7, '#ffffff'], [4.4, 7, '#ffffff']],
      panels: [[-7, 2.1, 0, 10, 0.8, 6, '#ffffff'], [7, 1.4, 0, 7, 0.9, 1.6, '#ffffff'], [-6.4, 0.75, 0, 14, 0.7, 0.03, '#101418'], [0, 1, 9, 8, 0.7, 2.4, '#ffffff']],
    },
    floor: { shadow: '#1a2238', depth: 0.62, mirror: 0.2 },
    dim: 0.55,
    wide: { yaw: -0.95, dist: 8.6, height: 1.0, look: [0, 0.58, 0.1], shift: [-0.02, -0.03] },
    tall: { yaw: -0.8, dist: 11.4, height: 1.3, look: [0, 0.5, 0.3], shift: [0.02, -0.035] },
    sweep: { at: [-0.85, 0.72, 0.95], reach: [0, 0.07, 0.75] },
  },
  sunset: {
    paint: '#d9dcdc', metal: 0.92, rough: 0.27, swirl: 3.4, trim: '#060707', leather: '#b5562c', caliper: '#ff7a3d', lamp: '#fff0d2', exposure: 1.05,
    room: {
      ground: '#5a2f28', horizon: '#ff8a4a', top: '#1b5f7c', level: 0.8,
      tubes: [],
      panels: [[-9, 1.1, 0, 26, 0.7, 1.9, '#ffb070'], [-9, 2.7, 0, 26, 1.7, 0.42, '#ff7d78'], [4, 0.9, -9, 12, 1, 2.2, '#ffc27a'], [0, 1.2, 9, 12, 1.4, 0.5, '#e98a80']],
    },
    floor: { shadow: '#1c0c0c', depth: 0.9, mirror: 0.42 },
    dim: 0.55,
    wide: { yaw: -1.3, dist: 9.4, height: 0.86, look: [0, 0.6, 0], shift: [0, -0.155] },
    tall: { yaw: -1.0, dist: 12.4, height: 1.0, look: [0, 0.55, 0.1], shift: [0, -0.005] },
    sweep: { at: [-0.95, 0.68, 0.4], reach: [0, 0.08, 1.0] },
  },
};
