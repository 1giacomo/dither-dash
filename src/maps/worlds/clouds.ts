import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { dots, ease, once, paint, pass, room, sprite, stamp, trouble, wrap, type G } from './paint';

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
  cloud(g, -130, 212, 260, 78, 31, [sky, pale, warm]);
  cloud(g, 650, 208, 260, 72, 33, [sky, pale, warm]);
  cloud(g, 262, 236, 330, 70, 5, [sky, pale, warm]);
  cloud(g, 20, 268, 240, 66, 12, [pale, warm, cream]);
  cloud(g, 470, 272, 260, 62, 17, [pale, warm, cream]);
  cloud(g, -170, 274, 240, 58, 41, [pale, warm, cream]);
  cloud(g, 670, 270, 240, 64, 43, [pale, warm, cream]);
  cloud(g, 250, 292, 300, 48, 21, [pale, warm, cream]);
}

const drifters = once(() => ([[86, 26, 31], [64, 20, 37], [104, 30, 44], [54, 16, 52]] as const).map(([w, h, seed]) =>
  sprite(Math.ceil(w * 1.2), Math.ceil(h * 1.5), g => cloud(g, w * 0.6, h * 1.5 - 1, w, h, seed, [T.sky[1], T.sky[2], T.sky[4]!]))));

const BIRD = [['#...#', '.#.#.', '..#..'], ['.....', '##.##', '..#..']];

/** Clouds drift by, and sometimes one loses a slice. The balloon is a real one: see src/pieces/landmarks. */
export function scene(g: G, { time, calm }: View): void {
  const slow = calm ? 0 : time;
  drifters().forEach((c, i) => {
    const x = Math.round(pass(noise(i, 1) * 860 + slow * (5 + i * 2.5), 130)), y = [24, 92, 150, 58][i]!;
    const t = calm ? null : trouble(time, 6.5, 0.5, i * 1.6);
    for (let row = 0; row < c.height; row += 4) {
      const by = t !== null && noise(t, row + i) > 0.6 ? Math.round((noise(t + 3, row) - 0.5) * 34) : 0;
      g.drawImage(c, 0, row, c.width, 4, x + by, y + row, c.width, 4);
    }
  });
  if (calm) return;
  for (let i = 0; i < 5; i++) {
    const side = Math.abs(i - 2);
    stamp(g, BIRD[Math.floor(time * 4 + i * 0.6) % 2]!, room.x + room.w + 48 - wrap(time * 21, room.w + 390) + side * 11, 40 + (i - 2) * 6 + side * 2, { '#': T.sky[6]! });
  }
  dots(g, T.sky[4]!, 0.25, pass(time * 40, 100), 176, 60, 1);
}
