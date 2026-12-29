import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { along, dots, ease, paint, pass, px, room, slip, soft, stamp, trouble, wrap, type G } from './paint';

/** T.sky: night, blue, dusk, far hill, near hill, moon, firefly, wool. */
type Sky = [string, string, string, string, string, string, string, string];
const MOON = { x: 398, y: 62 };

const ridge = (x: number, seed: number, wide: number, high: number) => (soft(x / wide, seed) - 0.5) * high + (soft(x / (wide / 4), seed + 1) - 0.5) * high * 0.12;

export function backdrop(g: G): void {
  const [night, blue, dusk, far, near, moon, , wool] = T.sky as readonly string[] as Sky;
  paint(g, [night, blue, dusk], (x, y) => 2 * ease(-20, 230, y) + (noise(x, y) < 0.0022 * ease(170, 10, y) ? 2 : 0));
  for (const i of along(23)) px(g, wool, i * 23 + noise(i, 1) * 23, room.y + noise(i, 2) * (130 - room.y), 1, 1);
  paint(g, [null, dusk, moon], (x, y) => {
    const d = Math.hypot(x - MOON.x, y - MOON.y), bite = Math.hypot(x - MOON.x - 11, y - MOON.y + 6);
    return d < 26 && bite > 23 ? 2 : 0.6 * ease(95, 22, d);
  });
  // hills behind hills: all of them look a little like somebody lying down
  paint(g, [far, blue], (x, y) => { const top = 176 + ridge(x, 11, 90, 84); return y < top ? null : ease(top, top + 90, y) * 0.9; });
  for (const i of along(20)) { // firs on the ridge
    const x = 8 + i * 20 + noise(i, 5) * 9, top = 176 + ridge(x, 11, 90, 84), tall = 7 + noise(i, 6) * 9;
    for (let j = 0; j < tall; j++) px(g, far, x - j * 0.28, top - tall + j + 1, 1 + j * 0.56, 1);
  }
  paint(g, [near, night], (x, y) => { const top = 224 + ridge(x, 31, 70, 60); return y < top ? null : ease(top, 288, y) * 1.1; });
  // sheep that sleep on the far side
  for (const [x, flip] of [[54, 0], [84, 1], [452, 0]] as const) {
    const y = 218 + ridge(x, 31, 70, 60);
    stamp(g, flip ? SHEEP.map(r => [...r].reverse().join('')) : SHEEP, x, y, { w: wool, k: night });
  }
}
const SHEEP = ['...wwwww..', '.wwwwwwwkk', 'wwwwwwwwkk', '.wwwwwww..', '..k...k...'];

/** Fireflies, and clouds that pass in front of the moon. */
export function scene(g: G, { time, calm }: View): void {
  const [night, , dusk, , , , fly, wool] = T.sky as readonly string[] as Sky;
  const t = calm ? 0 : time;
  for (let i = 0; i < 3; i++) {
    const x = Math.round(pass(noise(i, 40) * 860 + t * (3 + i * 1.5), 120)), y = 40 + i * 26;
    for (let j = 0; j < 4; j++) dots(g, dusk, 0.5, x + j * 14, y - [0, 5, 7, 2][j]!, 30, 7 + [0, 5, 7, 2][j]!);
    dots(g, night, 0.4, x + 4, y + 4, 62, 3);
  }
  for (let i = 0; i < 28; i++) {
    const glow = Math.sin(t * (1 + noise(i, 9)) + i * 2.1);
    if (glow < -0.2) continue;
    const x = room.x + noise(i, 7) * room.w + Math.sin(t * 0.6 + i) * 12, y = 96 + noise(i, 8) * 120 + Math.sin(t * 0.9 + i * 1.7) * 8;
    px(g, fly, x, y, glow > 0.6 ? 2 : 1, glow > 0.6 ? 2 : 1);
  }
  if (calm) return;
  const star = wrap(t, 9);
  if (star < 0.5) for (let i = 0; i < 14; i++) px(g, wool, 90 + star * 300 + i * 3, 20 + star * 90 + i, i > 10 ? 2 : 1, 1);
  const bad = trouble(t, 8, 0.4, 5);
  if (bad !== null) for (let i = 0; i < 4; i++) slip(g, MOON.x - 40, MOON.y - 28 + Math.floor(noise(bad, i) * 52), 80, 3, (noise(bad, i + 5) - 0.5) * 26);
}
