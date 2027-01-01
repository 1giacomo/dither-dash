import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { band, dots, down, ease, paint, pass, px, room, slip, soft, stamp, trouble, wrap, type G } from './paint';

/** T.sky: morning blue, pale blue, cream, far sea, wet sand, dry sand, dark wood, white, terracotta. */
type Sky = [string, string, string, string, string, string, string, string, string];
const HORIZON = 146, LIGHT = { x: 214, y: 34 };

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
  wreck(g, wood, clay, wet);
  // posts below the pier and the landing stage
  for (const [x, top] of [[488, 70], [552, 70], [612, 70], [568, 6], [626, 6]] as const) {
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

/** Half sunk in the sand, and it was red once. Its deck is real: see `layouts.ts`. */
function wreck(g: G, wood: string, clay: string, wet: string): void {
  const x0 = 480, x1 = 624, deck = 182;
  for (let i = 0; i < 76; i++) {
    const from = x0 - 14 + i * 0.5, to = x1 + 4 - i * 0.16;
    px(g, wood, from, deck + i, to - from, 1);
    dots(g, clay, i < 8 ? 0.9 : i % 9 === 8 ? 0 : Math.max(0.12, 0.62 - i * 0.008), from + 2, deck + i, to - from - 4, 1);
  }
  for (let i = 0; i < 3; i++) { // portholes
    const x = 520 + i * 32;
    for (let dy = -5; dy < 6; dy++) { const w = Math.round(Math.sqrt(30 - dy * dy)); px(g, wet, x - w, deck + 24 + dy, w * 2, 1); if (Math.abs(dy) < 4) px(g, wood, x - w + 2, deck + 24 + dy, w * 2 - 4, 1); }
  }
  // a hole with its ribs showing
  for (let i = 0; i < 26; i++) { const w = 15 + noise(i >> 2, 4) * 12; px(g, wood, 566 - w, deck + 42 + i, w * 2, 1); }
  for (let i = 0; i < 4; i++) px(g, wet, 549 + i * 11, deck + 42, 2, 26);
  // what is left of the mast
  for (let i = 0; i < 62; i++) px(g, wood, 512 + i * 0.3, deck - i, 4, 1);
  px(g, wood, 516, deck - 44, 30, 2);
  for (let i = 0; i < 18; i++) dots(g, wet, 0.7, 519 + i * 0.3, deck - 42 + i, 20 - i, 1);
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
