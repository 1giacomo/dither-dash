import { HEIGHT } from '../core/constants';
import { bayer } from '../design/dither';
import { noise } from '../design/glitch';
import { T, type Material } from '../design/theme';
import { ease, soft } from './worlds/paint';

/** A pixel inside the ground. All distances in px. */
export interface Spot {
  x: number; y: number;
  /** Below the surface one can stand on. Light coming in from lower steps next door makes it smaller. */
  depth: number;
  /** To the nearest side with air next to it. 99 = none in this tile. */
  side: number;
  /** To the underside. 99 = none in this tile. */
  under: number;
  /** Position across a trunk or pillar, 0 = left side, 1 = right side. null in wide ground. */
  across: number | null;
}
/** How bright: 0 outline, 1 deep, 2 dark, 3 mid, 4 light, halves are dithered. Or a color of its own. */
export type Shade = number | string;

/** Straight line between points [depth, brightness]. */
function along(points: readonly (readonly [number, number])[], at: number): number {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!;
    if (at <= x1) return y0 + ((at - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1]![1];
}
/** Bright under the edge, then quickly dark, so big rocks stay calm. */
const SKIN = [[2, 4], [6, 3.5], [16, 2.6], [40, 1.9], [90, 1.35], [150, 1.15]] as const;

/** Small signs carved into sandstone. */
const CARVINGS = [
  ['.#####.', '#..#..#', '.#####.', '..#.#..', '.#...#.'],
  ['..###..', '..#.#..', '#######', '...#...', '...#...'],
  ['.......', '#.#.#.#', '.#.#.#.', '#.#.#.#', '.......'],
  ['...##..', '..###..', '.####..', '######.', '..#.#..'],
  ['...#...', '#.###.#', '.#####.', '#.###.#', '...#...'],
];

/**
 * Round clumps, the front ones over those behind. Says how far down a pixel is
 * inside its clump, from 0 at the top to 1 at the bottom, a little less on the left.
 */
function clump(x: number, y: number, w: number, h: number): number {
  const row = Math.floor(y / h);
  for (let j = 2; j >= -1; j--) {
    const line = row + j, shift = (line & 1) * w * 0.5;
    let best: number | null = null, near = 1;
    for (let i = -1; i <= 1; i++) {
      const col = Math.floor((x + shift) / w) + i, r = w * (0.62 + noise(col, line) * 0.22);
      const dx = (x + shift - (col + 0.3 + noise(line, col) * 0.4) * w) / r;
      const dy = (y - (line + 0.5 + noise(col + 5, line) * 0.3) * h) / r, d = dx * dx + dy * dy;
      if (d < near) { near = d; best = 0.5 + dy * 0.5 + dx * 0.12; }
    }
    if (best !== null) return best;
  }
  return 1;
}
/** Dither between colors that aren't the body of the ground. */
const pick = (colors: readonly string[], level: number, x: number, y: number): string =>
  colors[Math.max(0, Math.min(colors.length - 1, Math.floor(level + bayer(x & 7, y & 7))))]!;

const paint: Record<Material, (s: Spot) => Shade> = {
  rock({ x, y, depth }) {
    // strata: short dark cracks, and now and then a paler stone
    const cx = Math.floor((x + ((y >> 3) & 1) * 9) / 18), seed = noise(cx + 5, (y >> 3) + 60), inCell = (x + ((y >> 3) & 1) * 9) % 18;
    const crack = depth > 5 && y % 8 === 3 && inCell > 2 && inCell < 4 + seed * 13 && seed > 0.45;
    const stone = depth > 9 && seed < 0.09 && inCell < 4 && y % 8 > 4;
    return along(SKIN, depth) - (crack ? 0.75 : 0) + (stone ? 0.55 : 0);
  },

  /** Big blocks, laid with an offset. Some carry a carving. */
  sandstone({ x, y, depth }) {
    const row = y >> 4, shifted = x + (row & 1) * 16, block = shifted >> 5, ix = shifted & 31, iy = y & 15;
    const tone = 3.75 - 1.3 * ease(4, 120, depth) + (noise(block, row) - 0.5) * 0.6;
    if (iy === 15 || ix === 31) return tone - 1.5;
    if (iy === 0 || ix === 0) return tone + 0.5;
    const carving = CARVINGS[Math.floor(noise(block + 9, row + 50) * 16)];
    if (carving && depth > 15 && carving[(iy - 5)]?.[ix - 12] === '#') return tone - 1.2;
    return noise(x, y) < 0.05 ? tone - 0.7 : tone;
  },

  /** Glazed tiles. A row of studs behind the safety line, and a darker band further down. */
  tile({ x, y, depth }) {
    if (depth > 3 && depth < 6 && x % 6 < 3) return 1.4;
    const ix = x & 7, iy = y & 7, tone = 3.7 - 1.5 * ease(10, 110, depth) - (depth >= 24 && depth < 32 ? 1.2 : 0);
    if (ix === 7 || iy === 7) return tone - 1.5;
    if (iy === 0 && ix < 5 || ix === 0 && iy < 4) return tone + 0.6;
    return tone - (noise(x >> 3, y >> 3) < 0.07 ? 0.8 : 0);
  },

  /** A crown of leaves on top of bark. */
  wood({ x, y, depth, under, across }) {
    const leaves = under < 16 ? 99 : 26 + Math.floor(noise(x >> 2, 5) * 8);
    if (depth < leaves) {
      if (depth < 4 + noise(x, 3) * 5 && x % 3) return T.edge; // grass
      if (depth > leaves - 3) return T.outline;
      const down = clump(x, y, 13, 9) + ease(8, 34, depth) * 0.25;
      return pick([T.edge, T.line, T.sky[5] ?? T.line, T.outline], 0.2 + down * 1.9, x, y);
    }
    // round trunks: lit from the left
    const tone = across === null ? 3 - ease(20, 120, depth) : 3.9 - across * 2.1;
    const grain = noise(x >> 1, Math.floor((y + noise(x >> 1, 2) * 40) / 24));
    const kx = (x % 48) - 24, ky = (y % 56) - 30, knot = Math.hypot(kx, ky * 0.8);
    if (knot < 6 && noise(x >> 4, y >> 6) > 0.4) return knot % 3 < 1.2 ? tone - 1.2 : tone - 0.2;
    return tone - (grain < 0.3 ? 0.9 : grain > 0.88 ? -0.4 : 0) - (depth < leaves + 5 ? 0.8 : 0);
  },

  /** Heaps of round puffs, each lit from above. */
  cloud({ x, y, depth, under }) {
    return 4.75 - clump(x, y, 21, 13) * 2.3 - 0.9 * ease(4, 70, depth) - 0.9 * ease(15, 0, under);
  },

  /** Old houses. Behind some windows there is still light. */
  brick({ x, y, depth, side, under }) {
    const line = Math.floor(y / 6), shifted = x + (line & 1) * 6, brick = Math.floor(shifted / 12);
    const tone = 3.6 - 1.4 * ease(4, 130, depth);
    if (depth > 18 && side > 90 && under > 90 && (x >> 4) % 2 === 0 && (y >> 4) % 2 === 1) {
      const ix = x & 15, iy = y & 15;
      if (ix > 2 && ix < 13 && iy > 1 && iy < 14) {
        if (ix === 3 || ix === 12 || iy === 2 || iy === 13 || ix === 8) return 0;
        return noise(x >> 4, y >> 4) > 0.55 ? (iy < 6 ? T.mid : T.sky[5] ?? T.light) : 1;
      }
    }
    if (depth > 5 && depth < 8) return 1.5; // a ledge under the roof
    if (y % 6 === 5 || shifted % 12 === 11) return tone - 1.5;
    return tone + (noise(brick, line) - 0.5) * 1.1;
  },

  /** Riveted plates with a warning stripe under the edge. */
  metal({ x, y, depth }) {
    if (depth > 2 && depth < 8) return ((x + depth) >> 2) % 2 ? 4 : 1;
    if (depth === 8) return 0.6;
    const ix = x & 31, iy = y & 31, tone = 3.4 - 1.3 * ease(8, 130, depth) + (noise(x >> 5, y >> 5) - 0.5) * 0.5;
    if (ix === 31 || iy === 31) return tone - 1.7;
    if (ix === 0 || iy === 0) return tone + 0.6;
    const rx = Math.min(ix, 31 - ix), ry = Math.min(iy, 31 - iy);
    if (rx > 2 && rx < 5 && ry > 2 && ry < 5) return rx === 3 && ry === 3 ? tone + 1 : tone - 0.9;
    return tone + (noise(y, x >> 4) < 0.12 ? 0.35 : 0);
  },

  /** Cake: icing that ran down, sprinkles, then sponge, cream and chocolate. */
  candy({ x, y, depth }) {
    const run = 6 + Math.floor(soft(x / 5, 4) * 11);
    if (depth < run) {
      const drop = noise(x >> 2, y >> 1);
      return depth > 2 && depth < run - 2 && drop < 0.2 ? T.sky[drop < 0.07 ? 3 : drop < 0.14 ? 5 : 4] ?? 4 : 4;
    }
    if (depth < run + 2) return 1.6;
    const layer = depth % 27;
    if (layer < 12) return noise(x >> 1, y >> 1) < 0.1 ? 2.2 : 3;
    if (layer < 15) return 4;
    return noise(x, y) < 0.06 ? 2.7 : layer === 26 ? 1 : 2;
  },

  /** A window of an old computer: title bar, then something to read. The bottom of the screen is the task bar. */
  window({ x, y, depth, side, under }) {
    const right = side === 15 - (x & 15);
    if (y >= HEIGHT - 32) { // buttons, one per program
      const ix = x % 48, iy = y - (HEIGHT - 32);
      if (iy < 5 || iy > 26 || ix < 2 || ix > 45) return 3;
      if (iy === 5 || ix === 2) return 4;
      if (iy === 26 || ix === 45) return 1.5;
      return iy > 13 && iy < 17 && ix > 8 && ix < 12 + noise(x / 48 | 0, 8) * 28 && ix % 5 ? 1 : 3;
    }
    if (side < 2 || under < 2) return right || under < 2 ? 2 : 4;
    if (depth < 12) {
      if (depth < 4 || side < 3) return 3;
      if (right && side > 4 && side < 12) return depth > 5 && depth < 10 && (side === 6 || side === 10 || depth === 6 || depth === 9) ? 1 : 3;
      return T.sky[4] ?? 1;
    }
    if (depth < 14 || side < 4 || under < 4) return depth === 13 ? 2 : 3;
    const line = depth % 6, word = noise(x >> 3, (depth / 6 | 0) + 20);
    return line < 2 && side > 8 && under > 6 && word > 0.25 ? 2 : 4;
  },

  /** Grass, then soil with roots and stones in it. */
  earth({ x, y, depth }) {
    const grass = 4 + Math.floor(noise(x >> 1, 6) * 7);
    if (depth < grass) return depth < grass - 3 ? T.edge : pick([T.edge, T.outline], 0.4, x, y);
    const cx = x >> 4, cy = y >> 4, ox = 4 + noise(cx, cy + 40) * 8, oy = 4 + noise(cx + 9, cy + 40) * 8, r = 2 + noise(cx + 4, cy + 44) * 3;
    const far = Math.hypot((x & 15) - ox, ((y & 15) - oy) * 1.3);
    const tone = 3.3 - 1.7 * ease(8, 100, depth);
    if (depth > 14 && noise(cx + 2, cy + 50) < 0.4 && far < r) return far > r - 1 ? tone - 1.3 : tone + ((y & 15) < oy ? 0.8 : 0.2);
    if (depth < 30 && noise(x, 12) < 0.12 && depth < grass + 4 + noise(x, 13) * 16) return tone - 1.2; // roots
    return tone - (noise(x >> 1, y >> 1) < 0.12 ? 0.8 : 0) - (Math.sin(y / 5 + soft(x / 20, 3) * 5) > 0.8 ? 0.4 : 0);
  },
};

export const texture = (spot: Spot): Shade => paint[T.material](spot);

/** The line along a wall and its notches, lit and in shadow: what one can hold on to. */
export const holds = (depth: number): readonly [lit: Shade, shadow: Shade] =>
  T.material === 'wood' && depth < 32 ? [T.line, T.sky[5] ?? T.line] : [T.light, T.mid];

/**
 * Clouds have no straight sides: they end in bumps, two per tile, and the sky
 * shows between them. Says how far inside its bump a pixel is: below 0 is sky,
 * 0 is the line around the cloud. `along` runs along the side, `inward` away from it.
 */
export function inPuff(along: number, inward: number): number {
  const middle = 6 + Math.floor(noise(along >> 4, 77) * 5), at = along & 15;
  const [from, to] = at < middle ? [0, middle] : [middle, 16];
  const toEnd = Math.min(at - from, to - 1 - at);
  return inward - (toEnd === 0 ? 3 : toEnd === 1 ? 1 : 0);
}
