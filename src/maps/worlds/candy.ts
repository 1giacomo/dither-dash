import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { clamp, ease, once, paint, px, room, slip, sprite, trouble, wrap, type G } from './paint';

/** T.sky: pink, pale pink, cream, deep pink, mint, butter, plum. */
type Sky = [string, string, string, string, string, string, string];
const POPS = [{ x: 98, y: 104, r: 34, tint: 3 }, { x: 392, y: 118, r: 40, tint: 4 }, { x: 160, y: 168, r: 20, tint: 5 }, { x: 338, y: 182, r: 18, tint: 3 }];

/** A gumdrop: a dome with sugar on it. */
function gumdrop(g: G, x: number, base: number, w: number, h: number, color: string, light: string, shade: string): void {
  paint(g, [light, color, shade], (px, py) => {
    const dx = (px - x) / (w / 2), up = (base - py) / h, half = Math.sqrt(1 - clamp(up) ** 2.6) * 0.92 + 0.08;
    if (up > 1 || Math.abs(dx) > half) return null;
    return noise(px, py) < 0.07 ? 0 : 0.95 + dx * 0.35 - up * 0.45;
  }, { x: x - w / 2, y: base - h, w, h });
}

export function backdrop(g: G): void {
  const [pink, pale, cream, deep, mint, butter, plum] = T.sky as readonly string[] as Sky;
  paint(g, [pink, pale, cream], (_, y) => 2.1 * ease(-20, 220, y));
  // a doughnut for a sun
  paint(g, [cream, butter, deep, plum], (x, y) => {
    const dx = x - 236, dy = y - 44, d = Math.hypot(dx, dy);
    if (d > 30 || d < 9) return null;
    const icing = 25 + Math.sin(Math.atan2(dy, dx) * 7) * 2.2;
    return d < icing && d > 12 ? (noise(x >> 1, y >> 1) < 0.1 ? 0 : 2 - ease(-26, 10, dx + dy) * 0.4 + ease(10, 30, dx + dy) * 0.3) : 1;
  }, { x: 200, y: 10, w: 72, h: 68 });
  for (const [x, y, w] of [[60, 44, 60], [350, 40, 78], [470, 74, 56], [-36, 78, 52], [590, 40, 64]] as const) paint(g, [null, cream], (px, py) => { // candy floss
    const d = Math.min(...[0, 1, 2].map(i => Math.hypot(px - x - (i - 1) * w * 0.26, (py - y + (i % 2) * 5) * 1.25) - w * (i === 1 ? 0.25 : 0.17)));
    return 0.8 * ease(4, -5, d);
  }, { x: x - w, y: y - 26, w: w * 2, h: 52 });
  gumdrop(g, -96, 262, 170, 88, butter, cream, butter);
  gumdrop(g, 616, 262, 160, 74, mint, cream, mint);
  gumdrop(g, 50, 262, 150, 78, mint, cream, mint);
  gumdrop(g, 212, 262, 170, 62, pale, cream, pink);
  gumdrop(g, 300, 262, 130, 84, butter, cream, butter);
  gumdrop(g, 470, 262, 170, 92, pink, cream, deep);
  for (const p of POPS) px(g, cream, p.x - 2, p.y + p.r - 2, p.r > 25 ? 5 : 3, 288 - p.y);
  for (const p of POPS) px(g, pink, p.x + (p.r > 25 ? 2 : 0), p.y + p.r - 2, 1, 288 - p.y);
  gumdrop(g, 134, 288, 110, 46, pink, cream, deep);
  gumdrop(g, 356, 288, 124, 50, mint, cream, mint);
  gumdrop(g, 240, 290, 90, 34, butter, cream, butter);
  for (const [x, dir] of [[32, 1], [452, -1]] as const) cane(g, x, 176, dir, cream, deep);
}

/** A stick of candy with a hook. */
function cane(g: G, x: number, y: number, dir: number, cream: string, stripe: string): void {
  paint(g, [cream, stripe], (px, py) => {
    const dx = (px - x) * dir, d = Math.hypot(dx - 10, py - y);
    const on = py >= y ? Math.abs(dx) < 4 : Math.abs(d - 10) < 4;
    return on ? (wrap(dx + py, 14) < 6 ? 1 : 0) : null;
  }, { x: x - 30, y: y - 16, w: 60, h: 120 });
}

const FRAMES = 12;
/** Lollipops, turned a little further in each frame. The swirl has three arms, so a third of a turn is enough. */
const pops = once(() => POPS.map(p => Array.from({ length: FRAMES }, (_, f) => sprite(p.r * 2 + 2, p.r * 2 + 2, g => {
  const [, , cream, , , , plum] = T.sky as readonly string[] as Sky, tint = T.sky[p.tint]!;
  paint(g, [cream, tint, plum], (x, y) => {
    const dx = x - p.r, dy = y - p.r, d = Math.hypot(dx, dy);
    if (d > p.r) return null;
    if (d > p.r - 1.5) return 1.35;
    const arm = Math.sin((Math.atan2(dy, dx) - (f / FRAMES) * (Math.PI * 2 / 3)) * 3 + d / (p.r * 0.13));
    return arm > 0 ? 1 : dx + dy > p.r * 0.7 ? 0.4 : 0.05;
  }, { x: 0, y: 0, w: p.r * 2 + 2, h: p.r * 2 + 2 });
}))));

/** Lollipops turn, sprinkles fall, and one bite of the picture is missing now and then. */
export function scene(g: G, { time, calm }: View): void {
  POPS.forEach((p, i) => {
    const turn = calm ? 0 : Math.floor(time * (3 + i)), f = wrap(i % 2 ? -turn : turn, FRAMES);
    g.drawImage(pops()[i]![f]!, p.x - p.r, p.y - p.r);
  });
  if (calm) return;
  const colors = [T.sky[3]!, T.sky[4]!, T.sky[5]!, T.sky[6]!];
  for (let i = 0; i < 24; i++) {
    const y = room.y - 8 + wrap(noise(i, 2) * 400 + time * (16 + noise(i, 1) * 14), room.h + 12), x = room.x + noise(i, 3) * room.w + Math.sin(time + i) * 6;
    const flat = Math.sin(time * 2.4 + i * 2) > 0;
    px(g, colors[i % 4]!, x, y, flat ? 4 : 2, flat ? 2 : 4);
  }
  const p = POPS[Math.floor(time / 7) % 2]!, t = trouble(time, 7, 0.4, 3);
  if (t !== null) for (let i = 0; i < 4; i++) slip(g, p.x - p.r - 8, p.y - p.r + Math.floor(noise(t, i) * p.r * 2), p.r * 2 + 16, 4, (noise(t, i + 5) - 0.5) * 30);
}
