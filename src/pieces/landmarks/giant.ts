import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { bayer, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { drawText } from '../../design/text';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { launchFor } from '../gadgets/parts';
import { param } from '../kit';
import { around, ease, into, PHASE, tiles } from '../platforms/common';
import { px, shake } from '../platforms/look';
import { disc, picture, stamp, type G } from './parts';

type State = { t: number };

const COL = 8;                          // px, one step of the round belly. Half of that where it is steep, so that one can walk up
const BELLY_COLS = 18;
const FLANK = 4 * TILE, FLAT = 10;      // px, as high as the chest and the hips beside it, and what is always on top of that
const SNEEZE = 5;                       // every fifth breath
const DEEP = 1.15;                      // that one goes deeper
const HOLD = 0.3, OUT = 0.1;            // parts of a breath: holding it, and letting it all out

/**
 * How high everything lies, in tiles, from the back of the head to the chest and
 * from the hips to the toes, with a box of popcorn standing on the legs. It is the
 * ground of the map, which has the same shape (`layouts.ts`). Only the belly
 * between the two is a machine.
 */
export const LYING = { head: [5, 6, 6, 6, 7, 7, 6, 5, 3, 3, 4, 4, 4, 4], legs: [4, 4, 3, 7, 7, 7, 7, 3, 3, 3, 3, 3, 5, 7, 7, 7] } as const;

const length = (p: Piece) => param(p, 'breath', 2.4);
interface Breath { air: number; /** 0…1 while it holds its breath, about to sneeze. */ tickle: number; out: boolean; /** Seconds since the last sneeze. */ since: number }
function breath(p: Piece, time: number): Breath {
  const long = length(p), all = SNEEZE * long, t = into(time + param(p, 'phase', 0) * all, all), i = Math.floor(t / long), u = t / long - i;
  const boom = (SNEEZE - 1 + 0.45 + HOLD) * long, since = into(t - boom, all);
  if (i < SNEEZE - 1) return { air: 0.5 - 0.5 * Math.cos(2 * Math.PI * u), tickle: 0, out: false, since };
  if (u < 0.45) return { air: DEEP * ease(u / 0.45), tickle: 0, out: false, since };
  if (u < 0.45 + HOLD) return { air: DEEP, tickle: (u - 0.45) / HOLD, out: false, since };
  const after = u - 0.45 - HOLD;
  return { air: after < 0.03 ? DEEP : DEEP * (1 - ease((after - 0.03) / OUT)), tickle: 0, out: after < 0.03, since };
}
/** Where its strips begin, and where the last one ends. */
const EDGES: readonly number[] = (() => {
  const wide = BELLY_COLS * TILE, out = [0];
  for (let x = 0; x < wide; out.push(x)) x += x < wide / 4 || x >= wide * 3 / 4 ? COL / 2 : COL;
  return out;
})();
const STRIPS = EDGES.length - 1;
/** How much of the height each of them gets. Worked out once: the engine asks for them a million times. */
const ROUND: readonly number[] = Array.from({ length: STRIPS }, (_, i) => Math.sin(Math.PI * (EDGES[i]! + EDGES[i + 1]!) / 2 / (BELLY_COLS * TILE)));
/** The belly, in upright strips: a hill one can walk over. */
function strip(p: Piece, i: number, air: number): Rect {
  const r = pieceRect(p), bottom = r.y + r.h, x = EDGES[i]!, w = EDGES[i + 1]! - x;
  const top = bottom - FLANK - (FLAT + tiles(p, 'rise', 4) * air) * ROUND[i]!;
  return { x: r.x + x, y: top, w, h: bottom - top };
}
const all = (p: Piece, air: number): Rect[] => Array.from({ length: STRIPS }, (_, i) => strip(p, i, air));

/** The ground of this map is somebody, from edge to edge. Every breath lifts you, and every fifth one is a sneeze. */
export const giant: PieceDef<State> = {
  type: 'landmark.giant', name: 'Nerd on the couch', role: 'support', danger: 0.1, home: 'do-not-wake',
  size: { cols: BELLY_COLS, rows: 4 }, minSize: { cols: BELLY_COLS, rows: 4 }, maxSize: { cols: BELLY_COLS, rows: 4 },
  params: [
    { key: 'rise', label: 'A breath lifts you', min: 1, max: 6, step: 0.5, default: 4, unit: 'tiles' },
    { key: 'breath', label: 'One breath takes', min: 1.8, max: 5, step: 0.2, default: 2.4, unit: 's' },
    { key: 'sneeze', label: 'A sneeze throws you', min: 3, max: 10, step: 0.5, default: 7, unit: 'tiles' },
    PHASE,
  ],
  reach: p => all(p, DEEP).reduce(around),
  occupies: p => { const list = all(p, DEEP); return list.flatMap((r, i) => (i % 2 ? [] : [around(r, list[i + 1] ?? r)])); },
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const now = breath(piece, s.t), was = breath(piece, s.t - STEP), rise = tiles(piece, 'rise', 4), up = rise * (was.air - now.air) / STEP;
    const { x, y, h } = pieceRect(piece), base = y + h - FLANK, high = FLAT + rise * now.air, list: Collider[] = [];
    for (let i = 0; i < STRIPS; i++) {
      const top = base - high * ROUND[i]!, c: Collider = { x: x + EDGES[i]!, y: top, w: EDGES[i + 1]! - EDGES[i]!, h: y + h - top, kind: 'solid', vx: 0, vy: up * ROUND[i]!, part: i };
      if (now.out) c.bounce = launchFor(param(piece, 'sneeze', 7));
      list.push(c);
    }
    return list;
  },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), b = breath(piece, s.t), left = r.x - LYING.head.length * TILE, bottom = r.y + r.h, dx = b.tickle ? shake(view, 3) : 0;
    g.drawImage(lying(), left, bottom - TALL);
    belly(g, piece, b.air);
    g.drawImage(arm(), left + SHOULDER, bottom - ARM + 6);
    g.drawImage(face(b.out || b.since < 0.25 ? 'sneeze' : b.tickle ? 'tickle' : b.since < 1.2 ? 'peek' : b.air > 0.5 ? 'in' : 'asleep'), left + dx, bottom - TALL);
    const mouth = left + MOUTH, above = bottom - 7 * TILE;
    if (b.since < 0.5) for (let i = 0; i < 12; i++) { // out it comes
      const far = (view.calm ? 0.5 : b.since) * (60 + i * 16);
      px(g, COLOR.ink, mouth + ((i * 37) % 30) - 15 + (i % 2 ? 1 : -1) * far * 0.5, above - far * 0.8 + (i % 3) * 5, 2, 2);
    }
    if (b.since < 0.9) drawText(g, 'ACHOO', mouth, above - 34, COLOR.ink, 3, 'center');
    else if (!b.tickle && b.since > 2) for (let i = 0; i < 3; i++) {
      const u = view.calm ? i / 3 : (view.time / 3 + i / 3) % 1;
      drawText(g, 'Z', mouth + 4 + u * 30 + Math.sin(u * 9) * 3, above - 6 - u * 46, T.line, u > 0.4 ? 2 : 1);
    }
  },
};

const SKIN = ['#f0c29c', '#d4946f', '#a46852', '#6b4340'] as const, HAIR = ['#dd8442', '#b0582e', '#783522', '#47231d'] as const;
const SHIRT = ['#7a68ba', '#584a94', '#3c3269', '#261f46'] as const, PYJAMAS = ['#cf6a5c', '#a34a4a', '#70333d', '#452431'] as const;
const COUCH = ['#4a8a7e', '#34655f', '#234644', '#172e31'] as const, SOCK = ['#e9e2cc', '#bdb5a6', '#857f80', '#565260'] as const;
const PRINT = '#b4ea6a', RED = ['#d9483f', '#a8302f'] as const, CREAM = ['#fff3d6', '#d9c49c'] as const, BUTTER = ['#fff6d8', '#f4d67c', '#c99a45'] as const;
const BLUSH = '#e08a72', TEETH = '#f4f0dc';

const WIDE = (LYING.head.length + BELLY_COLS + LYING.legs.length) * TILE, TALL = 7 * TILE + 12;
/** px from the back of the head to the neck, collar, belly, hips, ankle and mouth. */
const NECK = 126, COLLAR = 154, BELLY = LYING.head.length * TILE, HIPS = BELLY + BELLY_COLS * TILE, ANKLE = HIPS + (LYING.legs.length - 5) * TILE - 6, MOUTH = 104;
const CORNER = 5;
/** px, how much of it is the seat of the couch, and where the popcorn stands. */
const SEAT = 20, BOX = { x: HIPS + 3 * TILE, w: 4 * TILE, h: 7 * TILE };

const heights: readonly number[] = [...LYING.head, ...Array<number>(BELLY_COLS).fill(4), ...LYING.legs];
const heightAt = (x: number) => heights[Math.max(0, Math.min(heights.length - 1, Math.floor(x / TILE)))]! * TILE;
/** px from the bottom up to where one can stand. Corners are rounded a little: that looks soft, and everything still is where it seems to be. */
function skinAt(x: number): number {
  const h = heightAt(x), into = x - Math.floor(x / TILE) * TILE;
  const off = Math.min(x < CORNER || heightAt(x - TILE) < h ? into : 99, x >= WIDE - CORNER || heightAt(x + TILE) < h ? TILE - 1 - into : 99);
  return off >= CORNER ? h : h - Math.round(CORNER - Math.sqrt(CORNER ** 2 - (CORNER - off - 0.5) ** 2));
}
/** The same without steps, for the light on it. */
const softAt = (x: number): number => { let sum = 0; for (let i = -3; i <= 3; i++) sum += heightAt(x + i * 8); return sum / 7; };

/** Paints pixels by how dark they are, from 0 to 3. */
const shaded = (g: G, tones: readonly string[], x: number, y: number, level: number) =>
  px(g, tones[Math.max(0, Math.min(3, Math.floor(level + bayer(x & 7, y & 7))))]!, x, y, 1, 1);
const oval = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.hypot((x - cx) / rx, (y - cy) / ry);

/** Everything but the belly. It never moves, so it is painted once. */
const lying = () => picture('giant lying', WIDE, TALL, g => {
  const inBox = (x: number) => x >= BOX.x && x < BOX.x + BOX.w;
  const inside = (x: number, y: number) => x >= 0 && x < WIDE && y < TALL && TALL - y <= skinAt(x);
  const curl = (x: number, y: number) => 27 + Math.sin(y / 5) * 4 + noise(x >> 2, y >> 2) * 5;
  for (let x = 0; x < WIDE; x++) {
    if (x >= BELLY && x < HIPS) continue;
    const top = TALL - skinAt(x), soft = softAt(x), slope = softAt(x - 7) - softAt(x + 7), foot = x >= ANKLE, tones = x < COLLAR ? SKIN : x < BELLY ? SHIRT : foot ? SOCK : PYJAMAS;
    for (let y = inBox(x) ? TALL - 3 * TILE : 0; y < TALL; y++) {
      if (y < top) { if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y + 1)) px(g, T.outline, x, y, 1, 1); continue; }
      if (y < top + 2) { px(g, T.edge, x, y, 1, 1); continue; }
      let level = Math.max(0, y - (TALL - soft)) / 46 + slope * 0.012 - 0.1;
      if (x > NECK - 6 && x < COLLAR) level += 0.8 - Math.abs(x - 140) * 0.03; // under the chin
      if (foot) { level = 0.2 + (y / TALL) * 1.2; if ((TALL - y) > 30 && (TALL - y) < 88 && (TALL - y) % 16 < 6) { shaded(g, COUCH, x, y, level); continue; } } // striped
      if (tones === PYJAMAS) level += (x % 14 < 2 ? 0.7 : 0) + (y % 12 < 2 ? 0.7 : 0) - (x % 14 === 7 || y % 12 === 7 ? 0.5 : 0); // checked
      const line = curl(x, y);
      if (x < line && x < COLLAR) shaded(g, HAIR, x, y, level + 0.3 + (Math.hypot((x % 9) - 4, (y % 8) - 4) > 3.4 ? 0.9 : 0)); else shaded(g, tones, x, y, level);
    }
  }
  // curls that stand off
  for (const [x, up, r] of [[3, 82, 5], [11, 98, 5], [21, 99, 6], [30, 98, 4]] as const) { disc(g, T.outline, x, TALL - up, r + 1); disc(g, HAIR[1], x, TALL - up, r); px(g, HAIR[0], x - 2, TALL - up - r + 1, 3, 2); px(g, HAIR[2], x, TALL - up + 1, 2, 2); }
  // an ear
  for (let y = 0; y < TALL; y++) for (let x = 28; x < 60; x++) {
    const d = oval(x, y, 43, TALL - 46, 10, 12), hole = oval(x, y, 45, TALL - 45, 5, 7);
    if (d < 1.14 && d >= 1) px(g, T.outline, x, y, 1, 1);
    else if (d < 1) shaded(g, SKIN, x, y, hole < 1 ? 2.2 : 0.4 + (y - TALL + 58) * 0.03);
  }
  // the pillow below the head, and the seat of the couch below everybody
  for (let x = 0; x < 132; x++) { const high = SEAT + 14 - Math.round(((x - 62) / 70) ** 4 * 8); px(g, T.outline, x, TALL - high - 1, 1, 1); for (let y = TALL - high; y < TALL - SEAT; y++) shaded(g, ['#d9b46a', '#b0854a', '#7a5838', '#4a3630'], x, y, 0.3 + (y - TALL + high) * 0.09 + (Math.sin(x / 9) > 0.8 ? 0.6 : 0)); }
  for (let x = 0; x < WIDE; x++) {
    px(g, T.outline, x, TALL - SEAT, 1, 1);
    if (x % 192 === 96) { px(g, T.outline, x, TALL - SEAT, 1, SEAT); continue; }
    for (let y = TALL - SEAT + 1; y < TALL; y++) shaded(g, COUCH, x, y, y < TALL - SEAT + 3 ? 0 : 0.7 + (y - TALL + SEAT) * 0.06 + ((x + y) % 4 === 0 ? 0.4 : 0));
  }
  // the collar, the seam of the sleeve, and a cord to close the trousers
  for (let x = COLLAR - 3; x < COLLAR + 4; x++) px(g, SHIRT[0], x, TALL - skinAt(x) + 2, 1, heightAt(x) - SEAT - 2);
  px(g, T.outline, COLLAR - 4, TALL - skinAt(COLLAR - 4) + 2, 1, 3 * TILE - SEAT - 2);
  for (let k = 0; k < 2; k++) px(g, k ? SOCK[0] : PYJAMAS[2], HIPS + (k ? 4 : 0), TALL - 4 * TILE + 2 + (k ? 10 : 0), k ? 2 : 10, k ? 15 : 4 * TILE - SEAT - 2);
  px(g, T.outline, ANKLE - 1, TALL - 3 * TILE + 2, 1, 3 * TILE - SEAT - 2); px(g, PYJAMAS[0], ANKLE - 7, TALL - 3 * TILE + 2, 6, 3 * TILE - SEAT - 2);
  // a hole in the sock, and the toe that made it
  disc(g, T.outline, WIDE - 30, TALL - 97, 9); disc(g, SKIN[1], WIDE - 30, TALL - 97, 8); disc(g, SKIN[0], WIDE - 31, TALL - 99, 5); px(g, CREAM[0], WIDE - 34, TALL - 103, 6, 3);
  popcorn(g);
});

/** A bucket with red stripes, full to the brim. Some of it is on the trousers by now. */
function popcorn(g: G): void {
  const { x, w, h } = BOX, top = TALL - h, foot = TALL - SEAT + 2;
  px(g, T.outline, x - 1, top + 12, w + 2, foot - top - 12);
  for (let y = top + 16; y < foot - 1; y++) {
    const cut = Math.round(((y - top) / h) * 4);
    for (let a = cut; a < w - cut; a++) {
      const stripe = Math.floor(((a - w / 2) / (w - 2 * cut) + 0.5) * 9) % 2, dark = bayer(a & 7, y & 7) < (a / w) * 0.75 - 0.15;
      px(g, (stripe ? CREAM : RED)[dark ? 1 : 0], x + a, y, 1, 1);
    }
    px(g, T.outline, x + cut - 1, y, 1, 1); px(g, T.outline, x + w - cut, y, 1, 1);
  }
  // a round label with one of them on it
  disc(g, T.outline, x + w / 2, top + 62, 17); disc(g, CREAM[0], x + w / 2, top + 62, 16); disc(g, RED[0], x + w / 2, top + 62, 13);
  puff(g, x + w / 2, top + 62, 2); 
  // the paper rim, in waves, and the heap above it
  for (let a = 0; a < w; a++) { const wave = Math.round(Math.abs(Math.sin((a / w) * Math.PI * 4)) * 4); px(g, T.outline, x + a, top + 15 - wave, 1, 2); px(g, CREAM[a % 16 < 2 ? 1 : 0], x + a, top + 17 - wave, 1, 4 + wave); }
  px(g, BUTTER[2], x, top + 1, w, 11); px(g, T.outline, x - 1, top, 1, 14); px(g, T.outline, x + w, top, 1, 14);
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) puff(g, x + 4 + i * 8 - row * 3 + (row ? 3 : 0), top + 10 - row * 5, 1);
  px(g, T.outline, x, top - 1, w, 1); px(g, T.edge, x, top, w, 2);
  for (const [a, up] of [[-9, 3 * TILE], [w + 7, 3 * TILE], [w + 19, 3 * TILE], [w + 52, 3 * TILE]] as const) puff(g, x + a, TALL - up + 7, 1);
}
/** One piece of popcorn: three bumps and the skin of the corn. */
function puff(g: G, x: number, y: number, scale: number): void {
  for (const [dx, dy, r] of [[-2, 1, 3], [2, 1, 3], [0, -2, 3]] as const) { disc(g, BUTTER[1], x + dx * scale, y + dy * scale, r * scale); disc(g, BUTTER[0], x + dx * scale - scale * 0.5, y + dy * scale - scale * 0.5, (r - 1) * scale); }
  px(g, BUTTER[2], x - scale / 2, y + scale, scale * 2, scale);
}

/** px, the arm: where it starts, and how much room the picture takes. It hangs down over the edge of the couch. */
const SHOULDER = BELLY - 44, ARM = 66, REACH = 64;
const arm = () => picture('giant arm', REACH, ARM, g => {
  const middle = (y: number) => 20 + y * 0.16, half = (y: number) => (y < 26 ? 6 + Math.sqrt(Math.max(0, 1 - ((12 - Math.min(12, y)) / 12) ** 2)) * 8 : 7.5 - (y - 26) * 0.06);
  const inside = (x: number, y: number) => y >= 1 && y < 50 && Math.abs(x + 0.5 - middle(y)) < half(y);
  for (let y = 0; y < ARM; y++) for (let x = 0; x < REACH; x++) {
    if (inside(x, y)) shaded(g, y < 26 ? SHIRT : SKIN, x, y, (y > 22 && y < 26 ? -0.4 : 0.4) + (x - middle(y)) * 0.1 + y * 0.008);
    else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) px(g, T.outline, x, y, 1, 1);
  }
  // a watch that counts, and a gamepad that is still in that hand
  px(g, T.outline, 17, 35, 18, 8); px(g, '#4a4660', 18, 36, 16, 6); px(g, PRINT, 23, 37, 6, 4); px(g, T.outline, 25, 38, 1, 2);
  for (let y = 0; y < 17; y++) {
    const cut = Math.max(0, 3 - y), own = y > 0 && y < 16;
    for (const [x, w] of y > 11 ? [[9, 11], [36, 11]] as const : [[9 + cut, 38 - 2 * cut]] as const) {
      px(g, T.outline, x, 47 + y, w, 1);
      if (own) px(g, y < 3 ? '#8287a5' : y > 11 ? '#3f4258' : '#5b5f7c', x + 1, 47 + y, w - 2, 1);
    }
  }
  px(g, T.outline, 15, 51, 2, 6); px(g, T.outline, 13, 53, 6, 2); px(g, RED[0], 39, 51, 3, 3); px(g, BUTTER[1], 36, 54, 3, 3); px(g, PRINT, 41, 55, 3, 3);
  for (let i = 0; i < 4; i++) { px(g, T.outline, 20 + i * 4, 46, 5, 10); px(g, SKIN[i % 2 ? 1 : 0], 21 + i * 4, 46, 3, 9); }
});

/** As much of the shirt as one can ever see, from the top of every strip down. Painted once: it only moves. */
const TALLEST = Math.ceil(FLANK + FLAT + 6 * TILE * DEEP) + 1;
/** Somebody from an old game, stretched over it. */
const INVADER = ['..a.....a..', '...a...a...', '..aaaaaaa..', '.aa.aaa.aa.', 'aaaaaaaaaaa', 'a.aaaaaaa.a', 'a.a.....a.a', '...aa.aa...'];
const shirt = () => picture('giant shirt', HIPS - BELLY, TALLEST, g => {
  const wide = HIPS - BELLY;
  for (let x = 0; x < wide; x++) for (let y = 0; y < TALLEST; y++) shaded(g, SHIRT, x, y, y / 52 + Math.max(0, x / wide - 0.45) * 1.1 - 0.1);
  stamp(g, INVADER, wide / 2 - 44, 15, { a: SHIRT[3] }, 8);
  stamp(g, INVADER, wide / 2 - 44, 13, { a: PRINT }, 8);
  for (let y = 13; y < 78; y++) for (let x = wide / 2; x < wide / 2 + 44; x++) if (INVADER[(y - 13) >> 3]?.[(x - wide / 2 + 44) >> 3] === 'a' && bayer(x & 7, y & 7) < (x - wide / 2) / 70) px(g, '#6fa84e', x, y, 1, 1);
  for (let x = 0; x < wide; x += 5) px(g, SHIRT[0], x, TALLEST - 6, 3, 1);
  px(g, T.edge, 0, 0, wide, 2);
});
function belly(g: G, p: Piece, air: number): void {
  const list = all(p, air), tops = list.map(r => Math.round(r.y)), bottom = Math.round(list[0]!.y + list[0]!.h);
  list.forEach((r, i) => {
    const y = tops[i]!, beside = (k: number) => tops[k] ?? bottom - FLANK;
    px(g, T.outline, r.x, y - 1, r.w, 1);
    for (const [x, k] of [[r.x - 1, i - 1], [r.x + r.w, i + 1]] as const) if (beside(k) > y) px(g, T.outline, x, y - 1, 1, beside(k) - y + 1);
    g.drawImage(shirt(), EDGES[i]!, 0, r.w, bottom - y, r.x, y, r.w, bottom - y);
  });
  // the couch goes on below
  px(g, T.outline, list[0]!.x, bottom - SEAT, HIPS - BELLY, 1);
  g.drawImage(lying(), 0, TALL - SEAT, BELLY, SEAT, list[0]!.x, bottom - SEAT, BELLY, SEAT);
  g.drawImage(lying(), 0, TALL - SEAT, HIPS - BELLY - BELLY, SEAT, list[0]!.x + BELLY, bottom - SEAT, HIPS - BELLY - BELLY, SEAT);
}

type Mood = 'asleep' | 'in' | 'tickle' | 'sneeze' | 'peek';
/** What moves in the face, seen from the side: an eye behind thick glasses, the nose and the open mouth. Painted once for every mood. */
const face = (mood: Mood) => picture(`giant ${mood}`, NECK + 10, TALL, g => {
  const dark = T.outline, at = (up: number) => TALL - up, slid = mood === 'sneeze' ? 7 : mood === 'tickle' ? 2 : 0;
  for (const [x, up] of [[72, 52], [78, 57], [83, 51], [77, 47]] as const) px(g, SKIN[2], x, at(up), 2, 2); // freckles
  for (let y = at(66); y < at(44); y++) for (let x = 64; x < 92; x++) if (oval(x, y, 78, at(54), 12, 9) < 1 && bayer(x & 7, y & 7) < 0.3) px(g, BLUSH, x, y, 1, 1);
  // the brow
  px(g, HAIR[2], 38, at(91 + slid), 20, 3); px(g, HAIR[1], 40, at(92 + slid), 15, 2);
  // glasses: a bow to the ear, and a lens that shows the film
  const cx = 51, cy = at(72 + slid);
  for (let i = 0; i < 16; i++) px(g, dark, 41 + Math.round(i * 0.3), at(50) - i, 3, 2);
  disc(g, dark, cx, cy, 15); disc(g, '#6f7896', cx, cy, 14); disc(g, dark, cx, cy, 12); disc(g, SKIN[0], cx, cy, 11);
  ditherRect(g, { x: cx - 8, y: cy - 8, w: 16, h: 16 }, '#a9ccff', 0.3);
  if (mood === 'peek') { disc(g, TEETH, cx, cy, 7); disc(g, dark, cx + 1, cy - 1, 4); px(g, TEETH, cx, cy - 3, 2, 2); }
  else if (mood === 'sneeze') for (const [x, y] of [[-6, -5], [-2, -3], [2, -1], [-2, 1], [-6, 3]] as const) px(g, dark, cx + x, cy + y, 6, 2);
  else for (let i = 0; i < 14; i++) px(g, dark, cx - 7 + i, cy + Math.round(Math.sin((i + 0.5) / 14 * Math.PI) * 4) - 1, 1, 2);
  px(g, '#f4fbff', cx - 7, cy - 8, 4, 2); px(g, '#f4fbff', cx - 9, cy - 6, 2, 4);
  px(g, dark, cx + 11, cy - 10, 9, 3); // the bridge, up to the nose
  // the nose, with a hole
  ditherRect(g, { x: 67, y: at(108), w: 22, h: 12 }, SKIN[0], 0.8);
  const wide = mood === 'tickle' ? 7 : mood === 'in' ? 5 : 4;
  px(g, dark, 90 - wide, at(98), wide, wide + 1);
  // the mouth opens upwards, between lip and chin
  const [w, h] = mood === 'sneeze' ? [18, 30] : mood === 'tickle' ? [12, 22] : mood === 'in' ? [10, 18] : [6, 11];
  for (let i = 0; i < h; i++) {
    const half = Math.max(1, Math.round((w / 2) * Math.sqrt(1 - (i / h) ** 2))), y = at(6 * TILE) + i;
    px(g, dark, MOUTH - half, y, half * 2, 1);
    if (h > 12 && i > h * 0.45 && half > 3) px(g, '#b04a56', MOUTH - half + 2, y, half * 2 - 3, 1);
  }
  if (h > 12) { px(g, TEETH, MOUTH - w / 2 + 1, at(6 * TILE) + 3, 2, 5); px(g, '#8fa2b8', MOUTH - w / 2 + 1, at(6 * TILE) + 5, 2, 1); }
  // crumbs on the chin
  for (const [x, up] of [[113, 74], [117, 70], [120, 66]] as const) px(g, BUTTER[1], x, at(up), 2, 2);
});
