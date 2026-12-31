import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { band, dots, down, ease, paint, pass, px, room, slip, soft, stamp, trouble, wrap, type G } from './paint';

/** T.sky: morning blue, pale blue, cream, far sea, wet sand, dry sand, dark wood, white, terracotta. */
type Sky = [string, string, string, string, string, string, string, string, string];
const HORIZON = 146, LIGHT = { x: 402, y: 34 };

export function backdrop(g: G): void {
  const [blue, pale, cream, sea, wet, sand, wood, white, clay] = T.sky as readonly string[] as Sky;
  paint(g, [blue, pale, cream], (_, y) => 2 * ease(-30, HORIZON, y));
  paint(g, [null, white], (x, y) => 0.95 * ease(0.52, 0.8, soft(x / 34, y / 9 + 3) * ease(6, 40, y) * ease(120, 70, y) * 1.25), band(room.y, 124 - room.y));
  // the sea never leaves for good: it waits out there
  paint(g, [sea, pale], (x, y) => (Math.sin(x / 3 + noise(0, y) * 40) > 0.75 - (y - HORIZON) / 70 ? 0.6 : 0.05), band(HORIZON, 34));
  // the harbour floor: sand, wet between the ripples
  paint(g, [sand, wet, wood], (x, y) => {
    const far = (y - HORIZON - 24) / 86;
    if (y < HORIZON + 24 + soft(x / 40, 2) * 8) return null;
    return 0.25 + far * 0.6 + (Math.sin(y * (1.5 - far) + soft(x / 26, y / 20) * 5) > 0.5 ? 0.45 : 0);
  }, down(HORIZON + 20));
  lighthouse(g, white, clay, wood);
  wreck(g, wood, wet);
  // posts below the pier and the landing stage
  for (const [x, top] of [[440, 100], [488, 100], [518, 52], [564, 52], [212, 100], [262, 100]] as const) {
    px(g, wood, x, top, 6, 258 - top);
    dots(g, wet, 0.5, x, top, 2, 258 - top);
    px(g, wood, x - 2, top + 2, 10, 3);
    dots(g, sea, 0.5, x, 148, 6, 100);
  }
}

function lighthouse(g: G, white: string, clay: string, wood: string): void {
  const { x, y } = LIGHT;
  for (let i = 0; i < 112; i++) {
    const w = 15 + i * 0.09, band = Math.floor(i / 22) % 2 === 1;
    px(g, band ? clay : white, x - w / 2, y + 14 + i, w, 1);
    dots(g, wood, 0.25, x + w / 6, y + 14 + i, w / 3, 1);
  }
  px(g, wood, x - 10, y + 12, 20, 3);
  px(g, wood, x - 6, y, 12, 12);
  for (let i = 0; i < 6; i++) px(g, clay, x - 2 - i, y - 6 + i, 4 + i * 2, 1);
  for (const at of [30, 58, 88]) px(g, wood, x - 2, y + at, 4, 6);
}

/** Half sunk in the sand, and it was red once. */
function wreck(g: G, wood: string, wet: string): void {
  for (let i = 0; i < 30; i++) {
    const w = 78 - i * 1.3, x = 196 + i * 0.4;
    dots(g, wood, i < 3 ? 1 : 0.85, x, 212 + i + i * 0.1, w, 1);
    if (i % 7 === 5) dots(g, wet, 0.6, x + 3, 212 + i, w - 8, 1);
  }
  for (let i = 0; i < 5; i++) px(g, wood, 204 + i * 13, 196 + noise(i, 4) * 8, 3, 20);
  for (let i = 0; i < 44; i++) px(g, wood, 238 + i * 0.35, 212 - i, 3, 1);
  px(g, wood, 240, 184, 26, 2);
}

const CRAB = [['k.....k', '.kccck.', 'ccccccc', '.k.k.k.'], ['.k...k.', '.kccck.', 'ccccccc', 'k.k.k.k']];
const GULL = [['w.....w', '.ww.ww.', '...w...'], ['.......', '.wwwww.', 'w..w..w']];

/** Gulls, crabs that wait for low tide, and the light on the tower. */
export function scene(g: G, { time, calm }: View): void {
  const [, , cream, , , , wood, white, clay] = T.sky as readonly string[] as Sky;
  const t = calm ? 0 : time;
  if (calm || wrap(t, 3) < 1.4) { px(g, cream, LIGHT.x - 4, LIGHT.y + 2, 8, 8); dots(g, white, 0.35, LIGHT.x - 14, LIGHT.y - 2, 28, 15); }
  for (let i = 0; i < 4; i++) {
    const x = pass(noise(i, 3) * 800 + t * (9 + i * 4), 24), y = 34 + i * 17 + Math.sin(t * 0.7 + i * 2) * 7;
    stamp(g, GULL[Math.floor(t * 3 + i) % 2]!, x, y, { w: white }, i % 2 ? 1 : 2);
  }
  for (let i = 0; i < 6; i++) {
    const walk = Math.sin(t * (0.5 + noise(i, 12) * 0.4) + i * 2), x = 8 + i * 92 + walk * 26;
    stamp(g, CRAB[Math.floor(t * 5 + i) % 2]!, x, 236 + (i % 3) * 4, { c: clay, k: wood });
  }
  const bad = calm ? null : trouble(t, 7, 0.4, 3);
  if (bad !== null) for (let i = 0; i < 5; i++) slip(g, room.x, HORIZON - 10 + Math.floor(noise(bad, i) * 60), room.w, 3, (noise(bad, i + 6) - 0.5) * 40);
}
