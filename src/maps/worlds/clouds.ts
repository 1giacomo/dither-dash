import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { dots, ease, once, paint, px, sprite, stamp, trouble, wrap, type G } from './paint';

/** T.sky: high sky, sky, pale sky, warm horizon, cream, blush, deep blue. */
type Sky = [string, string, string, string, string, string, string];

/** A heap of puffs with a flat bottom. `seed` decides its shape. */
function cloud(g: G, x: number, base: number, w: number, h: number, seed: number, colors: readonly (string | null)[]): void {
  const n = Math.max(4, Math.round(w / 16));
  const puffs = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n, r = h * (0.24 + 0.34 * Math.sin(t * Math.PI) * (0.6 + noise(seed, i) * 0.6));
    return { x: x + (t - 0.5) * (w - r), y: base - r * (0.7 + Math.sin(t * Math.PI) * 0.7 * noise(seed + 1, i)), r };
  });
  paint(g, colors, (px, py) => {
    if (py > base) return null;
    let level: number | null = null;
    for (const p of puffs) {
      const dx = (px - p.x) / p.r, dy = (py - p.y) / p.r;
      if (dx * dx + dy * dy < 1) level = Math.max(level ?? 0, 0.75 - dy * 0.55 - dx * 0.25);
      else if (Math.abs(dx) < 0.9 && py > p.y) level ??= 0.2;
    }
    return level === null ? null : level * (colors.length - 1);
  }, { x: x - w * 0.6, y: base - h * 1.5, w: w * 1.2, h: h * 1.5 + 1 });
}

export function backdrop(g: G): void {
  const [high, sky, pale, warm, cream] = T.sky as readonly string[] as Sky;
  paint(g, [high, sky, pale, warm], (_, y) => 3 * ease(-60, 300, y) - 0.1);
  paint(g, [null, cream], (x, y) => {
    const d = Math.hypot(x - 356, y - 64);
    return d < 24 ? 1 : 0.55 * ease(120, 24, d);
  });
  // banks of cloud down to the horizon, never as white as the ones that carry you
  cloud(g, 90, 206, 260, 74, 3, [sky, pale, warm]);
  cloud(g, 430, 214, 250, 84, 8, [sky, pale, warm]);
  cloud(g, 262, 236, 330, 70, 5, [sky, pale, warm]);
  cloud(g, 20, 268, 240, 66, 12, [pale, warm, cream]);
  cloud(g, 470, 272, 260, 62, 17, [pale, warm, cream]);
  cloud(g, 250, 292, 300, 48, 21, [pale, warm, cream]);
}

const drifters = once(() => ([[86, 26, 31], [64, 20, 37], [104, 30, 44], [54, 16, 52]] as const).map(([w, h, seed]) =>
  sprite(Math.ceil(w * 1.2), Math.ceil(h * 1.5), g => cloud(g, w * 0.6, h * 1.5 - 1, w, h, seed, [T.sky[1], T.sky[2], T.sky[4]!]))));

/** A balloon with stripes and a basket. */
const balloon = once(() => ([['#dd9f96', 15], ['#4d7ba8', 10]] as const).map(([, r], which) => sprite(r * 2 + 2, r * 3 + 6, g => {
  const color = which ? T.sky[6]! : T.sky[5]!, cream = T.sky[4]!, dark = T.line;
  paint(g, [color, cream], (x, y) => {
    const dy = (y - r - 1) / r, half = dy < 0.25 ? Math.sqrt(1 - Math.min(1, dy * dy)) : 0.97 * (1 - (dy - 0.25) / 1.15);
    const dx = (x - r - 0.5) / r;
    if (dy > 1.25 || Math.abs(dx) > half) return null;
    return Math.floor((dx / Math.max(0.12, half)) * 2.5 + 2.5) % 2 ? 0.95 : 0.1;
  }, { x: 0, y: 0, w: r * 2 + 2, h: r * 3 });
  px(g, dark, r - 2, r * 2.35, 1, 5);
  px(g, dark, r + 2, r * 2.35, 1, 5);
  px(g, dark, r - 2, r * 2.35 + 5, 5, 4);
})));

const BIRD = [['#...#', '.#.#.', '..#..'], ['.....', '##.##', '..#..']];

/** Clouds drift by, and sometimes one loses a slice. Two balloons take their time. */
export function scene(g: G, { time, calm }: View): void {
  const slow = calm ? 0 : time;
  [[250, 120, 4], [470, 60, -3]].forEach(([x, y, speed], i) => {
    const b = balloon()[i]!;
    g.drawImage(b, Math.round(wrap(x! + slow * speed!, 580) - 34), Math.round(y! + Math.sin(slow * 0.7 + i * 2) * 5));
  });
  drifters().forEach((c, i) => {
    const x = Math.round(wrap(noise(i, 1) * 640 + slow * (5 + i * 2.5), 660) - 130), y = [24, 92, 150, 58][i]!;
    const t = calm ? null : trouble(time, 6.5, 0.5, i * 1.6);
    for (let row = 0; row < c.height; row += 4) {
      const by = t !== null && noise(t, row + i) > 0.6 ? Math.round((noise(t + 3, row) - 0.5) * 34) : 0;
      g.drawImage(c, 0, row, c.width, 4, x + by, y + row, c.width, 4);
    }
  });
  if (calm) return;
  for (let i = 0; i < 5; i++) {
    const side = Math.abs(i - 2);
    stamp(g, BIRD[Math.floor(time * 4 + i * 0.6) % 2]!, 560 - wrap(time * 21, 900) + side * 11, 40 + (i - 2) * 6 + side * 2, { '#': T.sky[6]! });
  }
  dots(g, T.sky[4]!, 0.25, wrap(time * 40, 700) - 100, 176, 60, 1);
}
