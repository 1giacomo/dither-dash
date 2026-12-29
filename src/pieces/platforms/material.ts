import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';

/**
 * What planks and blocks look like in each world. A texture only says which
 * color a pixel has. Shape, bright edge and dark rim are the same everywhere
 * and are added in look.ts.
 *
 * x and y count from the top left of the plank or block. The first two rows
 * are the edge, so a body starts at row 2. `seed` makes neighbours differ.
 */
type Texture = (x: number, y: number, w: number, h: number, seed: number) => string;

/** one: a single block, with something carved into every tile. courses: layers, for walls and stairs. */
export type Motif = 'one' | 'courses';

interface Look {
  /** Thin things: rows 2 to 5. */
  plank: Texture;
  block: (x: number, y: number, w: number, h: number, seed: number, motif: Motif) => string;
  /** How many px the underside hangs lower (or ends higher) in this column. Nobody can touch the underside of a plank. */
  sag?: (x: number, w: number, thick: boolean) => number;
  /** How many px of grass stand on the edge in this column. */
  tuft?: (x: number, seed: number) => number;
  /** Soft things have no lit and shaded sides. */
  soft?: boolean;
}

/** 0 = deep, 1 = dark, 2 = mid, 3 = light, and everything in between dithered. */
const tone = (level: number, x: number, y: number): string =>
  [T.deep, T.dark, T.mid, T.light][Math.max(0, Math.min(3, Math.floor(level + bayer(x & 7, y & 7))))]!;

/** Small carvings, 5 px wide. */
const CARVED = [
  ['.###.', '#...#', '#.#.#', '#...#', '.###.'],            // sun
  ['.###.', '.#.#.', '..#..', '#####', '..#..', '..#..'],   // ankh
  ['..#..', '.#.#.', '#...#', '#####'],                     // pyramid
  ['.###.', '#.#.#', '.###.', '..#..', '..##.'],            // eye
] as const;

const rock: Look = {
  plank: (x, y, w) => {
    if (x === 0 || x === w - 1 || x % 16 === 0) return T.dark;
    return tone(3.2 - (y - 2) * 0.65, x, y);
  },
  block: (x, y, w, h, _seed, motif) => {
    const level = 3 - Math.max(0, y / (h - 1) - 1 / 3) * 3;
    if (motif === 'one') {
      const tx = x & 15, ty = y & 15;
      if (tx >= 4 && tx <= 11 && ty >= 5 && ty <= 12) {
        if (tx === 4 || ty === 5) return level > 1.6 ? T.dark : T.deep;
        if (tx === 11 || ty === 12) return level > 2.4 ? T.mid : T.light;
      }
      return tone(level, x, y);
    }
    const course = Math.floor((y - 1) / 8);
    if (y % 8 === 0 && y < h - 1) return T.deep;
    if ((x + (course % 2 ? 12 : 4)) % 16 === 0 && x < w - 1) return T.deep;
    return tone(level, x, y);
  },
};

/** Big cut stones, worn by the wind. */
const sandstone: Look = {
  plank: (x, y, w, _h, seed) => {
    if (x % 16 === 15 && x < w - 1) return y < 5 ? T.dark : T.deep;
    if (y === 5) return T.dark;
    if (noise(x + seed * 7, y) < 0.1) return T.mid;
    return tone(3.1 - (y - 2) * 0.35 - noise((x >> 4) + seed, 3) * 0.5, x, y);
  },
  block: (x, y, w, h, seed, motif) => {
    const fall = (y / h) * 0.8;
    if (motif === 'one') {
      const tx = x & 15, ty = y & 15;
      if ((tx === 15 && x < w - 1) || ty === 15) return T.dark;
      const sign = CARVED[Math.floor(noise((x >> 4) + seed * 3, (y >> 4) + 11) * CARVED.length)]!;
      const row = sign[ty - 5], cut = row?.[tx - 5] === '#';
      if (cut) return T.dark;
      if (sign[ty - 6]?.[tx - 5] === '#') return T.light; // the lower lip of the carving catches light
      return noise(x + seed * 7, y) < 0.06 ? T.mid : tone(2.75 - fall, x, y);
    }
    const course = y >> 3, along = x + (course & 1) * 8, stone = noise((along >> 4) + seed * 5, course + 31);
    const joint = y % 8 === 7 || along % 16 === 15;
    // corners of stones have broken off here and there
    const cx = Math.min(along % 16, 15 - (along % 16)), cy = 7 - (y % 8);
    if (cx + cy < 3 && stone < 0.35 && y > 3) return T.deep;
    if (joint) return T.dark;
    if (y % 8 === 0) return T.light;
    return noise(x + seed * 7, y) < 0.07 ? T.mid : tone(3 - stone * 0.9 - fall, x, y);
  },
  sag: (x, w, thick) => (thick ? 0 : x === w - 1 ? -2 : x === w - 2 ? -1 : 0), // the worn corner
};

/** Glazed tiles under a safety line. */
const tile: Look = {
  plank: (x, y, _w, _h, seed) => {
    if (y === 2) return T.deep;
    if (x % 4 === 3) return y === 5 ? T.deep : T.dark;
    return y === 5 || noise((x >> 2) + seed, 5) < 0.18 ? T.mid : T.light;
  },
  block: (x, y, w, h, seed, motif) => {
    if (y === 2) return T.deep;
    const fall = (y / h) * 0.9;
    if (motif === 'one') {
      const tx = x & 15, ty = y & 15, ring = Math.max(Math.abs(tx - 7.5), Math.abs(ty - 8.5));
      if ((tx === 15 && x < w - 1) || ty === 15) return T.dark;
      if (ring > 4 && ring < 5) return T.dark;
      if (ring < 1) return T.dark;
      return tone(3 - fall, x, y);
    }
    const course = y >> 2, along = x + (course & 1) * 4, one = noise((along >> 3) + seed * 3, course + 17);
    if (y % 4 === 3 || along % 8 === 7) return T.dark;
    if (one < 0.05) return T.deep; // a tile fell off
    return tone((one < 0.2 ? 2.4 : 3.1) - fall - (y % 4 === 2 ? 0.4 : 0), x, y);
  },
};

/** Logs with grass on top. */
const wood: Look = {
  plank: (x, y, w, _h, seed) => {
    if (y === 2 && noise((x + seed * 5) >> 1, seed + 2) < 0.4) return T.edge; // roots of the grass
    if (y === 2 || y === 5 || x === 0 || x === w - 1) return T.dark;
    if ((x + seed * 3) % 13 === 6) return y === 3 ? T.dark : T.deep; // a knot
    if (y === 3) return noise(Math.floor((x + seed) / 5), 1) < 0.3 ? T.mid : T.light;
    return noise(Math.floor((x + seed + 2) / 6), 2) < 0.4 ? T.dark : T.mid;
  },
  block: (x, y, w, _h, seed, motif) => {
    if (y === 2 && noise((x + seed * 5) >> 1, seed + 2) < 0.5) return T.edge;
    if (motif === 'one') { // sawn through: year rings
      const r = Math.hypot((x & 15) - 7.4, (y & 15) - 8.2);
      if (r < 1.2) return T.dark;
      if (r < 6.3) return Math.floor(r * 0.95 + noise(x >> 2, y >> 2) * 0.35) % 2 ? T.mid : T.light;
      return r < 7.7 ? T.dark : T.deep;
    }
    const course = y >> 3, py = y & 7;
    if (py === 7) return T.deep;
    // every second log shows its sawn end on the other side
    const end = course & 1 ? w - 1 - x : x;
    if (end < 8 && w >= 16) {
      const r = Math.hypot(end - 3, py - 3);
      return end === 7 ? T.deep : r < 1 ? T.dark : r < 2.2 ? T.light : r < 3.1 ? T.mid : r < 3.9 ? T.light : T.deep;
    }
    const grain = noise(Math.floor((x + course * 3 + seed) / 5), py + course * 8);
    if (py === 6) return T.dark;
    if (py < 3) return grain < 0.25 ? T.mid : T.light;
    return grain < 0.3 ? T.dark : T.mid;
  },
  tuft: (x, seed) => {
    const clump = noise(Math.floor(x / 11) + seed * 3, 7), at = x % 11;
    return clump > 0.62 ? 0 : at === 4 ? 2 : at === 3 || at === 6 ? 1 : at === 7 && clump < 0.3 ? 2 : 0;
  },
};

/** Where column x is inside its puff: −1 and 1 are the sides, 0 is the middle. */
function inPuff(x: number, w: number, size: number): number {
  const wide = w / Math.max(1, Math.round(w / size));
  return (((x + 0.5) % wide) / wide) * 2 - 1;
}
const puff = (x: number, w: number, size: number, tall: number): number =>
  Math.round(Math.sqrt(1 - inPuff(x, w, size) ** 2) * tall);

const cloud: Look = {
  soft: true,
  plank: (x, y, w) => {
    const left = 6 + cloud.sag!(x, w, false) - y; // px to the underside
    if (left <= 1) return T.dark;
    return y === 2 ? tone(2.5, x, y) : left <= 2 ? T.mid : T.light;
  },
  block: (x, y, w, h) => {
    const left = h + cloud.sag!(x, w, true) - y;
    if (left <= 1) return T.dark;
    // rows of round puffs, lit from above
    const row = Math.floor(y / 9), cx = ((x + (row & 1) * 7) % 14) - 6.5, cy = (y % 9) - 3.5;
    const far = Math.hypot(cx / 7, cy / 5.5);
    const level = 3.2 - (y / h) * 1.1 - (cy > 0 && far > 0.72 ? (far > 0.95 ? 1.1 : 0.5) : 0) - (y === 2 ? 0.5 : 0);
    return tone(level, x, y);
  },
  sag: (x, w, thick) => (thick ? puff(x, w, 11, 4) - 4 : puff(x, w, 10, 5) - 2),
};

const brick: Look = {
  plank: (x, y, w, _h, seed) => {
    if (y === 5) return T.deep;
    if (x % 8 === 7 && x < w - 1) return T.deep;
    return tone(3 - noise((x >> 3) + seed * 3, 1) * 1.3 - (y - 2) * 0.2, x, y);
  },
  block: (x, y, w, h, seed, motif) => {
    const fall = (y / h) * 0.7;
    if (motif === 'one' && (y & 15) < 8) { // a row of upright bricks on top
      if ((y & 15) === 7 || (x % 4 === 3 && x < w - 1)) return T.deep;
      return tone(3.1 - noise((x >> 2) + seed * 3, y >> 4) - fall, x, y);
    }
    const course = y >> 2, along = x + (course & 1) * 4;
    if (y % 4 === 3 || along % 8 === 7) return T.deep;
    return tone(3 - noise((along >> 3) + seed * 3, course + 5) * 1.4 - fall, x, y);
  },
};

/** Plates, rivets and girders. */
const metal: Look = {
  plank: (x, y, w) => {
    if (y === 2 || y === 5 || x === 0 || x === w - 1) return y === 2 ? T.deep : T.dark;
    if (x % 8 === 4) return y === 3 ? T.light : T.deep; // a rivet and its shadow
    return (x + y) % 16 < 3 ? T.light : T.mid;
  },
  block: (x, y, w, h, _seed, motif) => {
    const tx = x & 15, ty = y & 15, fall = (y / h) * 0.6;
    if (motif === 'courses' && w >= 16) { // a girder. One brace per tile, back and forth: a cross would look like a crate
      if (ty === 15 || x < 1 || x > w - 2) return ty === 15 ? T.deep : T.dark;
      if (ty > 12 || x < 3 || x > w - 4) return ty === 13 || x === 1 ? T.light : T.mid;
      const off = Math.abs(((x >> 4) + (y >> 4)) % 2 ? tx - ty - 1 : tx + ty - 14);
      return off < 1 ? T.light : off < 2 ? T.mid : off < 3 ? T.dark : T.deep;
    }
    if (ty === 15 || (tx === 15 && x < w - 1)) return T.deep;
    if (tx === 0) return T.light;
    for (const [rx, ry] of [[2, 4], [11, 4], [2, 11], [11, 11]] as const) {
      if (tx === rx && ty === ry) return T.light;
      if ((tx === rx || tx === rx + 1) && (ty === ry || ty === ry + 1)) return T.deep;
    }
    return tone(((tx + ty) % 16 < 4 ? 2.8 : 2.1) - fall, x, y);
  },
};

/** Sponge cake with icing that ran down the side. */
const icing = (x: number, seed: number): number => Math.round(noise(Math.floor(x / 3) + seed * 5, 4) * 3);
const candy: Look = {
  soft: true,
  plank: (x, y, _w, _h, seed) => {
    if (y <= 2 + Math.min(1, icing(x, seed))) return T.light;
    return y === 5 ? T.dark : noise(x, y + seed) < 0.12 ? T.dark : T.mid;
  },
  block: (x, y, _w, h, seed) => {
    if (y <= 3 + icing(x, seed)) return T.light;
    if (y <= 4 + icing(x, seed)) return T.dark; // the shadow under the icing
    if (y % 16 === 12 || y % 16 === 11) return y === h - 1 ? T.dark : T.light; // a layer of cream
    return noise(x, y + seed) < 0.1 ? T.deep : tone(2.1 - (y / h) * 0.7, x, y);
  },
};

/** Grey plastic with a bevel. Blocks are buttons, or windows with a title. */
const window: Look = {
  plank: (x, y, w) => {
    if (x === 0 || y === 2) return T.light;
    return x === w - 1 || y === 5 ? T.deep : x % 16 === 15 ? T.dark : T.mid;
  },
  block: (x, y, w, h, _seed, motif) => {
    const tx = motif === 'one' ? x & 15 : x, ty = motif === 'one' ? y & 15 : y, right = motif === 'one' ? 15 : w - 1, bottom = motif === 'one' ? 15 : h - 1;
    if (tx === 0 || ty <= 2) return T.light;
    if (tx === right || ty === bottom) return T.deep;
    if (tx === right - 1 || ty === bottom - 1) return T.dark;
    if (motif === 'one') return ty > 5 && ty < 11 && tx > 4 && tx < 11 && (ty === 6 || ty === 10 || tx === 5 || tx === 10) ? T.deep : T.mid;
    if (ty < 9 && tx > 1) return ty === 8 ? T.dark : T.line;
    return ty % 5 === 2 && tx > 3 && tx < right - 3 && noise(x >> 2, y) > 0.3 ? T.dark : T.mid;
  },
};

const LOOKS: Partial<Record<string, Look>> = { rock, sandstone, tile, wood, cloud, brick, metal, candy, window };

/** The look of the world being drawn. Anything unknown is made of rock. */
export const look = (): Look => LOOKS[T.material] ?? rock;
