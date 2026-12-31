import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { along, dots, down, ease, paint, pass, px, room, slip, soft, stamp, trouble, wrap, type G } from './paint';

/** T.sky: air, morning light, then greens from far to near, dark wood, sun, blossom. */
type Sky = [string, string, string, string, string, string, string, string];

/** Trees near enough to have a face. */
const HAPPY = [{ x: 122, base: 262, r: 30 }, { x: 206, base: 268, r: 24 }, { x: 352, base: 264, r: 33 }, { x: 442, base: 268, r: 26 }];
const FACE = ['#...#', '#...#', '.....', '#...#', '.###.'], BLINK = ['.....', '#...#', '.....', '#...#', '.###.'];

export function backdrop(g: G): void {
  const [air, morning, far, mid, near, dark, sun, blossom] = T.sky as readonly string[] as Sky;
  paint(g, [air, morning], (_, y) => ease(-10, 180, y));
  paint(g, [null, sun], (x, y) => { // sun with rays
    const dx = x - 398, dy = y - 50, d = Math.hypot(dx, dy);
    if (d < 22) return 1;
    const ray = Math.cos(Math.atan2(dy, dx) * 12) > 0.35 ? 0.42 : 0.16;
    return ray * ease(150, 24, d) + 0.35 * ease(44, 22, d);
  });
  for (const [x, y, w] of [[70, 46, 62], [268, 30, 46], [470, 92, 54], [-26, 88, 48]] as const) paint(g, [null, sun], (px, py) => {
    const d = Math.min(...[0, 1, 2, 3].map(i => Math.hypot(px - x - (i - 1.5) * w * 0.26, (py - y + (i % 2) * 5) * 1.2) - w * (i === 1 || i === 2 ? 0.24 : 0.16)));
    return py > y + 6 ? 0 : 0.85 * ease(3, -3, d);
  }, { x: x - w, y: y - 24, w: w * 2, h: 40 });

  // hills, then rows of round trees that get darker as they come closer
  paint(g, [morning, far, mid], (x, y) => {
    const top = 158 + Math.sin(x / 80 + 0.6) * 16 + Math.sin(x / 33) * 4;
    return y < top ? null : 0.55 + 0.7 * ease(0, 60, y - top);
  });
  for (const i of along(32)) tree(g, i * 32 + noise(i, 1) * 14, 206 + noise(i, 2) * 8, 11 + noise(i, 3) * 5, [morning, far, mid], mid);
  paint(g, [far, mid, near], (x, y) => {
    const top = 208 + Math.sin(x / 64 + 3) * 8;
    return y < top ? null : 0.6 + 0.8 * ease(0, 50, y - top);
  });
  for (const i of along(62)) tree(g, i * 62 + 10 + noise(i, 5) * 20, 238 + noise(i, 6) * 8, 17 + noise(i, 7) * 6, [far, mid, near], near);
  for (const t of HAPPY) { // a darker tree right behind each one makes it stand out
    tree(g, t.x, t.base + t.r * 0.08, t.r * 1.06, [dark], dark);
    tree(g, t.x, t.base, t.r, [far, mid, near], dark);
  }
  // undergrowth with a few blossoms
  paint(g, [mid, near, dark], (x, y) => {
    const top = 254 - soft(x / 13, 8) * 12;
    return y < top ? null : 0.7 + 1.3 * ease(0, 22, y - top) + (noise(x, y) - 0.5) * 0.4;
  }, down(236));
  for (const i of along(20)) { const x = i * 20 + noise(i, 11) * 18, y = 250 + noise(i, 12) * 14; px(g, i % 3 ? blossom : sun, x, y, 2, 2); px(g, dark, x, y + 2); }
}

function tree(g: G, x: number, base: number, r: number, colors: readonly string[], trunk: string): void {
  px(g, trunk, x - r * 0.13, base - r, Math.max(2, r * 0.26), r);
  const puffs = [[0, -2, 0.85], [-0.62, -1.4, 0.72], [0.66, -1.35, 0.7], [0, -1.25, 0.8]] as const;
  paint(g, colors, (px, py) => {
    let level: number | null = null;
    for (const [cx, cy, cr] of puffs) {
      const dx = (px - x - cx * r) / (cr * r), dy = (py - base - cy * r) / (cr * r);
      if (dx * dx + dy * dy < 1 - noise(px >> 1, py >> 1) * 0.12) level = 1 + (dx * 0.45 + dy * 0.8) * (colors.length - 2) * 0.62;
    }
    return level === null ? null : Math.max(0.15, level + (noise(px >> 1, py >> 1) - 0.5) * 0.5);
  }, { x: x - r * 1.5, y: base - r * 3, w: r * 3, h: r * 3 });
}

const BIRD = [['#...#', '.#.#.', '..#..'], ['.....', '##.##', '..#..']];

/** Leaves fall, birds pass, and the trees are happy. One of them has a bad connection. */
export function scene(g: G, { time, calm }: View): void {
  const [, , , mid, near, , sun, blossom] = T.sky as readonly string[] as Sky;
  HAPPY.forEach((t, i) => {
    const asleep = !calm && wrap(time + i * 1.7, 4.3) < 0.16, y = t.base - t.r * 1.45;
    stamp(g, asleep ? BLINK : FACE, t.x - 5, y, { '#': T.outline }, 2);
    dots(g, blossom, 0.7, t.x - 11, y + 5, 4, 3);
    dots(g, blossom, 0.7, t.x + 7, y + 5, 4, 3);
  });
  if (calm) return;
  for (let i = 0; i < 3; i++) stamp(g, BIRD[Math.floor(time * 5 + i) % 2]!, pass(time * 17 + i * 13, 100), 66 + i * 7 + Math.sin(time + i) * 5, { '#': near });
  for (let i = 0; i < 18; i++) {
    const fall = time * (13 + noise(i, 1) * 11) + noise(i, 2) * 400, y = room.y - 10 + wrap(fall, room.h);
    const x = room.x + noise(i, 3) * room.w + Math.sin(time * (0.8 + noise(i, 4)) + i) * 14;
    const flat = Math.sin(time * 3 + i) > 0;
    px(g, [mid, near, sun, blossom][i % 4]!, x, y, flat ? 3 : 2, flat ? 1 : 2);
  }
  const t = trouble(time, 8, 0.45, 4), sick = HAPPY[Math.floor(time / 8) % HAPPY.length]!;
  if (t !== null) for (let i = 0; i < 5; i++) {
    slip(g, sick.x - 48, sick.base - 84 + Math.floor(noise(t, i) * 60), 96, 3 + Math.floor(noise(t, i + 5) * 5), (noise(t, i + 9) - 0.5) * 28);
  }
}
