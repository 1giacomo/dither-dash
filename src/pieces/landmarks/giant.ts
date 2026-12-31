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
import { picture, type G } from './parts';

type State = { t: number };

const COL = 8;                          // px, one step of the round belly. Half of that where it is steep, so that one can walk up
const BELLY_COLS = 18;
const FLANK = 4 * TILE, FLAT = 10;      // px, as high as the chest and the hips beside it, and what is always on top of that
const SNEEZE = 5;                       // every fifth breath
const DEEP = 1.15;                      // that one goes deeper
const HOLD = 0.3, OUT = 0.1;            // parts of a breath: holding it, and letting it all out

/**
 * How high he lies, in tiles, from the back of his head to his chest and from
 * his hips to his toes. He is the ground of his map, which has the same shape
 * (`layouts.ts`). Only the belly between the two is a machine.
 */
export const LYING = { head: [5, 6, 6, 6, 7, 7, 6, 5, 3, 3, 4, 4, 4, 4], legs: [4, 4, 5, 6, 6, 5, 4, 3, 3, 3, 3, 3, 5, 7, 7, 7] } as const;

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
  type: 'landmark.giant', name: 'Sleeping giant', role: 'support', danger: 0.1, home: 'do-not-wake',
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
    g.drawImage(arm(), left + SHOULDER, bottom - ARM);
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

/** Green like a hill. His shirt is what one takes for a meadow, and his trousers for a field. */
const SKIN = ['#a8cf6a', '#6f9f4e', '#477640', '#2c4f36'] as const, SHIRT = ['#5f8fb0', '#44698f', '#304a70', '#213252'] as const;
const CLOTH = ['#b08a58', '#86653f', '#5c4532', '#3a2d29'] as const, BLUSH = '#d99a7a', TEETH = '#f4f0dc';

const WIDE = (LYING.head.length + BELLY_COLS + LYING.legs.length) * TILE, TALL = 7 * TILE + 12;
/** px from the back of his head to his neck, collar, belly, hips, ankle and mouth. */
const NECK = 126, COLLAR = 154, BELLY = LYING.head.length * TILE, HIPS = BELLY + BELLY_COLS * TILE, ANKLE = HIPS + (LYING.legs.length - 5) * TILE - 6, MOUTH = 104;
const CORNER = 5;

const heights: readonly number[] = [...LYING.head, ...Array<number>(BELLY_COLS).fill(4), ...LYING.legs];
const heightAt = (x: number) => heights[Math.max(0, Math.min(heights.length - 1, Math.floor(x / TILE)))]! * TILE;
/** px from the bottom up to his skin. Corners are rounded a little, so that he looks soft and still is where he seems to be. */
function skinAt(x: number): number {
  const h = heightAt(x), into = x - Math.floor(x / TILE) * TILE;
  const off = Math.min(x < CORNER || heightAt(x - TILE) < h ? into : 99, x >= WIDE - CORNER || heightAt(x + TILE) < h ? TILE - 1 - into : 99);
  return off >= CORNER ? h : h - Math.round(CORNER - Math.sqrt(CORNER ** 2 - (CORNER - off - 0.5) ** 2));
}
/** The same without steps, for the light on him. */
const softAt = (x: number): number => { let sum = 0; for (let i = -3; i <= 3; i++) sum += heightAt(x + i * 8); return sum / 7; };

/** Paints pixels by how dark they are, from 0 to 3. */
const shaded = (g: G, tones: readonly string[], x: number, y: number, level: number) =>
  px(g, tones[Math.max(0, Math.min(3, Math.floor(level + bayer(x & 7, y & 7))))]!, x, y, 1, 1);
const oval = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) => Math.hypot((x - cx) / rx, (y - cy) / ry);

/** All of him but the belly. He never moves, so he is painted once. */
const lying = () => picture('giant lying', WIDE, TALL, g => {
  const inside = (x: number, y: number) => x >= 0 && x < WIDE && y < TALL && TALL - y <= skinAt(x);
  for (let x = 0; x < WIDE; x++) {
    if (x >= BELLY && x < HIPS) continue;
    const top = TALL - skinAt(x), soft = softAt(x), slope = softAt(x - 7) - softAt(x + 7);
    const foot = x >= ANKLE + 8, cuff = x >= ANKLE - 4 && !foot, tones = x < COLLAR || foot || cuff ? SKIN : x < BELLY ? SHIRT : CLOTH;
    for (let y = 0; y < TALL; y++) {
      if (y < top) { if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y + 1)) px(g, T.outline, x, y, 1, 1); continue; }
      if (y < top + 2) { px(g, T.edge, x, y, 1, 1); continue; }
      const deep = Math.max(0, y - (TALL - soft));
      let level = deep / 52 + slope * 0.012 - 0.1;
      if (x > NECK - 6 && x < COLLAR) level += 0.9 - Math.abs(x - 140) * 0.03; // under the chin
      if (foot) level = 0.35 + (y / TALL) * 1.3 + (x - WIDE + 34) * 0.008;
      shaded(g, tones, x, y, level);
    }
  }
  const dots = (color: string, amount: number, x: number, up: number, w: number, h: number) => ditherRect(g, { x, y: TALL - up, w, h }, color, amount);
  // hair like a tuft of grass, at the back of his head
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(noise(i, 3) * 26), up = skinAt(x), long = 5 + Math.floor(noise(i, 4) * 16);
    px(g, SKIN[i % 3 ? 2 : 3], x, TALL - up + 2 + (i % 4) * 9, 2, long);
  }
  for (const [x, long] of [[5, 6], [10, 9], [15, 7], [21, 8], [27, 5]] as const) { px(g, T.outline, x - 1, TALL - skinAt(x) - long, 4, long); px(g, SKIN[1], x, TALL - skinAt(x) - long + 1, 2, long); }
  // an ear
  for (let y = 0; y < TALL; y++) for (let x = 24; x < 56; x++) {
    const d = oval(x, y, 40, TALL - 36, 11, 14), hole = oval(x, y, 42, TALL - 35, 6, 9);
    if (d < 1.12 && d >= 1) px(g, T.outline, x, y, 1, 1);
    else if (d < 1) shaded(g, SKIN, x, y, hole < 1 ? 2.4 : 0.6 + (y - TALL + 50) * 0.03);
  }
  // his collar, stripes on his chest as on the belly, and a belt
  for (let x = COLLAR - 3; x < COLLAR + 5; x++) px(g, SHIRT[0], x, TALL - skinAt(x) + 2, 1, 62), px(g, T.outline, COLLAR - 4, TALL - skinAt(COLLAR - 4) + 2, 1, 60);
  for (let k = 1; k < 4; k++) dots(SHIRT[0], 0.5, COLLAR + 6, 4 * TILE - 6 - k * 17, BELLY - COLLAR - 6, 3);
  for (let k = 0; k < 2; k++) px(g, k ? '#c9a24a' : '#2b2224', HIPS + (k ? 3 : 0), TALL - 4 * TILE + 2 + (k ? 20 : 0), k ? 6 : 11, k ? 12 : 62);
  // a patch on his knee, seams, and the hem of his trousers
  const knee = HIPS + 3 * TILE + 5, high = TALL - 6 * TILE;
  px(g, T.outline, knee - 1, high + 13, 24, 22);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) px(g, SHIRT[(i + j) % 2 ? 1 : 0], knee + i * 6 - (i ? 1 : 0), high + 14 + j * 5, 6, 5);
  for (let i = 0; i < 5; i++) { px(g, TEETH, knee + 1 + i * 5, high + 11, 1, 3); px(g, TEETH, knee + 1 + i * 5, high + 33, 1, 3); }
  for (let x = HIPS + 14; x < ANKLE - 6; x += 5) px(g, CLOTH[3], x, TALL - 20 - Math.round(Math.sin((x - HIPS) / 30) * 4), 3, 1);
  px(g, CLOTH[0], ANKLE - 10, TALL - 3 * TILE + 2, 7, 46); px(g, T.outline, ANKLE - 3, TALL - 3 * TILE + 2, 1, 46); px(g, CLOTH[2], ANKLE - 10, TALL - 3 * TILE + 2, 1, 46);
  // the sole of his foot, with toes: the big one first
  const from = WIDE - 3 * TILE;
  let x = from;
  for (const w of [15, 10, 9, 8, 6]) {
    if (x > from) px(g, T.outline, x - 1, TALL - 7 * TILE, 1, 15);
    px(g, SKIN[0], x + 2, TALL - 7 * TILE + 5, w - 5, 4);
    x += w;
  }
  for (const [cx, up, rx, ry] of [[from + 24, 78, 18, 11], [from + 14, 24, 15, 13]] as const) for (let y = 0; y < TALL; y++) for (let a = from - 14; a < WIDE; a++) {
    if (oval(a, y, cx, TALL - up, rx, ry) < 1 && bayer(a & 7, y & 7) < 0.45) px(g, BLUSH, a, y, 1, 1);
  }
  for (let i = 0; i < 16; i++) px(g, SKIN[3], from + 34 - Math.round(Math.sin(i / 5) * 5), TALL - 58 + i, 1, 1);
});

/** px, his arm: where it starts, how high it reaches, how far down his side it goes. */
const SHOULDER = BELLY - 26, ARM = 48, REACH = 300, WRIST = REACH - 52;
/** It lies in front of the belly, which goes up and down behind it. */
const arm = () => picture('giant arm', REACH, ARM, g => {
  const middle = (x: number) => 20 + 12 * ease(Math.min(1, x / (REACH - 60))), half = (x: number) => (x < 14 ? 6 + Math.sqrt(14 ** 2 - (14 - x) ** 2) * 0.65 : x < WRIST - 12 ? 15 - x * 0.016 : x < WRIST ? 13 : x < WRIST + 8 ? 9 : 11);
  const inside = (x: number, y: number) => x >= 0 && x < REACH - 4 && Math.abs(y - middle(x)) < (x > REACH - 14 ? 7 : half(x));
  for (let x = 0; x < REACH; x++) for (let y = 0; y < ARM; y++) {
    if (inside(x, y)) shaded(g, x < WRIST ? SHIRT : SKIN, x, y, x > WRIST - 8 && x < WRIST ? -0.5 : 0.5 + (y - middle(x)) * 0.075);
    else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) px(g, T.outline, x, y, 1, 1);
  }
  for (const [i, long] of [18, 20, 19].entries()) px(g, T.outline, REACH - 6 - long, 26 + i * 5, long, 1); // fingers
  px(g, SHIRT[2], WRIST - 8, Math.round(middle(WRIST - 8)) - 12, 1, 24);
});

/** As much of the shirt as one can ever see, from the top of every strip down. Painted once: it only moves. */
const TALLEST = Math.ceil(FLANK + FLAT + 6 * TILE * DEEP) + 1;
const shirt = () => picture('giant shirt', HIPS - BELLY, TALLEST, g => {
  const wide = HIPS - BELLY;
  for (let x = 0; x < wide; x++) for (let y = 0; y < TALLEST; y++) shaded(g, SHIRT, x, y, y / 52 + Math.max(0, x / wide - 0.45) * 1.1 - 0.1);
  // stripes that go round with it
  for (let k = 1; k < 8; k++) ditherRect(g, { x: 0, y: 6 + k * 17, w: wide, h: 3 }, SHIRT[0], 0.5);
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
  for (const u of [0.2, 0.4, 0.6, 0.8]) { // buttons
    const i = EDGES.findIndex(x => x > u * (HIPS - BELLY)), x = list[i]!.x + 1, y = tops[i]! + 9;
    px(g, T.outline, x - 1, y, 7, 5); px(g, T.outline, x, y - 1, 5, 7);
    px(g, '#e9d8a0', x, y, 5, 5);
    px(g, '#8a6f4a', x + 1, y + 2, 1, 1); px(g, '#8a6f4a', x + 3, y + 2, 1, 1);
  }
}

type Mood = 'asleep' | 'in' | 'tickle' | 'sneeze' | 'peek';
/** What moves in his face, seen from the side: an eye, his nose and the open mouth. Painted once for every mood. */
const face = (mood: Mood) => picture(`giant ${mood}`, NECK + 10, TALL, g => {
  const dark = T.outline, at = (up: number) => TALL - up, dots = (color: string, amount: number, x: number, up: number, w: number, h: number) => ditherRect(g, { x, y: at(up), w, h }, color, amount);
  // brow and eye
  const brow = mood === 'tickle' || mood === 'sneeze' ? 4 : 0;
  px(g, SKIN[3], 36, at(82 + brow), 20, 3); px(g, SKIN[3], 34, at(80 + brow), 4, 3);
  if (mood === 'peek') { px(g, dark, 38, at(74), 17, 13); px(g, TEETH, 39, at(73), 15, 11); px(g, dark, 46, at(70), 6, 8); px(g, TEETH, 47, at(69), 2, 2); }
  else if (mood === 'sneeze') { px(g, dark, 38, at(73), 6, 2); px(g, dark, 43, at(71), 6, 2); px(g, dark, 48, at(69), 6, 2); px(g, dark, 43, at(67), 6, 2); px(g, dark, 38, at(65), 6, 2); }
  else {
    for (let i = 0; i < 16; i++) px(g, dark, 38 + i, at(70 - Math.round(Math.sin((i + 0.5) / 16 * Math.PI) * 5)), 1, 2);
    for (const [x, up] of [[40, 64], [45, 62], [50, 63]] as const) px(g, dark, x, at(up), 1, 4);
  }
  // the nose, round, with a hole
  dots(SKIN[0], 0.8, 67, 106, 22, 14); dots(SKIN[2], 0.5, 66, 88, 28, 4);
  px(g, SKIN[3], 64, at(92), 2, 14); px(g, SKIN[3], 65, at(80), 5, 2);
  const wide = mood === 'tickle' ? 7 : mood === 'in' ? 5 : 4;
  px(g, dark, 90 - wide, at(98), wide, wide + 1);
  for (let y = at(72); y < at(50); y++) for (let x = 60; x < 90; x++) if (oval(x, y, 75, at(61), 12, 8) < 1 && bayer(x & 7, y & 7) < 0.45) px(g, BLUSH, x, y, 1, 1);
  // the mouth opens upwards, between lip and chin
  const [w, h] = mood === 'sneeze' ? [18, 30] : mood === 'tickle' ? [12, 22] : mood === 'in' ? [10, 18] : [5, 11];
  for (let i = 0; i < h; i++) {
    const half = Math.max(1, Math.round((w / 2) * Math.sqrt(1 - (i / h) ** 2))), y = at(6 * TILE) + i;
    px(g, dark, MOUTH - half, y, half * 2, 1);
    if (h > 12 && i > h * 0.45 && half > 3) px(g, '#8a4a5a', MOUTH - half + 2, y, half * 2 - 3, 1);
  }
  if (h > 12) px(g, TEETH, MOUTH - w / 2 + 1, at(6 * TILE) + 3, 2, 5);
  for (let i = 0; i < 8; i++) px(g, SKIN[3], MOUTH + i, at(50 - Math.round(i * i * 0.12)), 1, 1);
});
