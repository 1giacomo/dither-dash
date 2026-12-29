import type { Rect, View } from '../../core/types';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { corners, px, type Edge } from './look';

type G = CanvasRenderingContext2D;

/** How something comes apart. Everything unknown breaks like rock. */
const WAYS: Partial<Record<string, 'sand' | 'splinters' | 'puffs' | 'shards' | 'sparks' | 'bricks'>> = {
  sandstone: 'sand', wood: 'splinters', cloud: 'puffs', tile: 'shards', metal: 'sparks', brick: 'bricks', candy: 'shards', window: 'shards',
};
const way = () => WAYS[T.material] ?? 'chunks';
/** Clouds have no cracks. They get holes. */
export const dissolves = (): boolean => way() === 'puffs';

const pick = <A>(list: readonly A[], n: number): A => list[Math.min(list.length - 1, Math.floor(n * list.length))]!;

/** A box flying apart, `t` seconds after it broke. The same every time. */
function debris(g: G, r: Rect, t: number, seed: number): void {
  const kind = way(), area = r.w * r.h, of = (k: number, i: number) => noise(seed + k, i);
  const count = Math.min(140, Math.round(area / { sand: 3, splinters: 11, puffs: 14, shards: 9, sparks: 11, bricks: 12, chunks: 7 }[kind]));
  const body = [T.light, T.light, T.mid, T.mid, T.dark];
  for (let i = 0; i < count; i++) {
    const life = 0.35 + 0.35 * of(0, i), age = t / life;
    if (age > 1) continue;
    const x0 = r.x + of(1, i) * r.w, y0 = r.y + of(3, i) * r.h, side = of(2, i) - 0.5, color = pick(body, of(5, i));
    if (kind === 'sand') { // runs straight down, from the bottom up
      const fall = Math.max(0, t - 0.25 * (1 - of(3, i)));
      px(g, color, x0 + side * 14 * fall, y0 + 260 * fall * fall, 1, fall > 0.1 ? 2 : 1);
    } else if (kind === 'puffs') { // drifts apart and shrinks
      const size = Math.ceil((2 + 3 * of(6, i)) * (1 - age)), x = x0 + side * 46 * t, y = y0 - 16 * t * (0.4 + of(4, i));
      px(g, color, x - size / 2, y - size / 2, size, size);
      if (size > 2) px(g, color, x - size / 2 - 1, y - size / 2 + 1, size + 2, size - 2);
    } else {
      const x = x0 + side * (kind === 'splinters' || kind === 'sparks' ? 110 : 50) * t;
      const y = y0 - of(4, i) * (kind === 'splinters' ? 80 : 45) * t + 260 * t * t;
      if (kind === 'splinters') { // long, thin and spinning
        const long = 3 + Math.floor(of(6, i) * 3), flat = Math.floor(t * 9 + of(7, i) * 2) % 2 === 0;
        px(g, i % 7 ? color : T.edge, x, y, flat ? long : 1, flat ? 1 : long);
      } else if (kind === 'sparks' && i % 3 === 0) px(g, age < 0.5 ? COLOR.ink : COLOR.gold, x + side * 60 * t, y - 20 * t);
      else {
        const big = age < 0.6 ? 2 : 1;
        px(g, i % 9 ? color : T.edge, x, y, big + (kind === 'bricks' || kind === 'sparks' ? 1 : 0), big);
      }
    }
  }
}

/** What comes loose from below while something is about to give way. `amount` 0…1. */
export function strain(g: G, r: Rect, amount: number, seed: number, view: View): void {
  if (view.calm || amount <= 0) return;
  const sand = way() === 'sand', drift = way() === 'puffs', count = Math.round(r.w / (sand ? 2 : 6));
  for (let i = 0; i < count; i++) {
    if (noise(seed + 21, i) > 0.3 + amount) continue;
    const at = view.time * (drift ? 1.6 : 3.5) + noise(seed + 22, i), gone = at % 1, round = Math.floor(at);
    // sand keeps running from the same few holes, everything else lets go anywhere
    const x = r.x + (sand ? Math.floor(noise(seed + 23, i % 4) * r.w) + (i % 2) : noise(seed + round, i) * r.w);
    px(g, i % 3 ? T.mid : T.light, x, r.y + r.h + gone * (drift ? 6 : 14), 1, way() === 'splinters' || sand ? 2 : 1);
  }
}

/** Cracks through a box at the corner of the picture, one per `every` px. `amount` 0…1. */
export function cracks(g: G, w: number, h: number, amount: number, seed: number, every = 8): void {
  if (amount <= 0 || dissolves()) return;
  const split = way() === 'splinters', count = Math.max(1, Math.round(w / every));
  for (let i = 0; i < count; i++) {
    const wide = w / count;
    if (split) { // along the grain
      const y = 2 + Math.floor(noise(seed + 31, i) * (h - 3)), long = Math.round(wide * amount);
      px(g, T.outline, i * wide + (wide - long) / 2, y, long);
      if (amount > 0.4) px(g, T.outline, i * wide + noise(seed + 33, i) * (wide - 2), Math.max(0, y - 2), 1, 2);
      continue;
    }
    let x = i * wide + 1 + noise(seed + 31, i) * (wide - 2);
    const long = Math.ceil(h * Math.min(1, amount * (0.7 + 0.6 * noise(seed + 32, i))));
    for (let y = 0; y < long; y++) {
      px(g, T.outline, x, y, amount > 0.7 && y > 1 ? 2 : 1);
      x = Math.max(1, Math.min(w - 3, x + Math.round((noise(i + seed, y) - 0.5) * 2.4)));
    }
  }
}

/** Seconds before it returns in which something gathers again. */
const GATHER = 0.6;

/**
 * A piece that is not there. Its corners stay, what is left of it flies off,
 * and shortly before it is back its pixels gather. `body` draws the piece at `r`.
 */
export function absent(
  g: G, r: Rect, since: number, until: number, seed: number, view: View, body: (dress: { edge: Edge; wear: number }) => void,
): void {
  if (until < Infinity) corners(g, r);
  if (until < GATHER) body({ edge: 'ghost', wear: 0.35 + 0.6 * Math.max(0, until / GATHER) });
  if (since > 0.7) return;
  if (!view.calm) debris(g, r, since, seed);
  else if (since < 0.4) body({ edge: 'ghost', wear: 0.5 + since });
}
