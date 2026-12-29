import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { HEIGHT, STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, ease, into } from '../platforms/common';
import { px, shake } from '../platforms/look';
import type { G } from './parts';

type State = { t: number };

const SLICE = 2 * TILE;
/** Tiles that a slice is higher than the lowest one, from the side where the fork begins. */
const TIERS = [0, 0, 1, 2, 2, 0, 1, 2, 2, 1, 0];
const SERVE = 0.9;   // s, a new cake comes up
const EMPTY = 0.7;   // s with nothing on the plate
const WARN = 0.6;    // s, the slice trembles below the fork
const STAB = 0.3;    // s, the fork's way down, and up again

const count = (p: Piece) => Math.max(1, Math.floor((p.cols * TILE) / SLICE));
const bite = (p: Piece) => param(p, 'bite', 0.45);
const rest = (p: Piece) => param(p, 'rest', 1.5);
const round = (p: Piece) => SERVE + rest(p) + count(p) * bite(p) + EMPTY;
/** When the fork takes a slice, counted from the moment the cake comes up. */
const eaten = (p: Piece, i: number) => SERVE + rest(p) + (i + 0.5) * bite(p);

/** Slice 0 is the first one to go. */
function slice(p: Piece, i: number): Rect {
  const r = pieceRect(p), up = TIERS[i % TIERS.length]! * TILE, at = param(p, 'from', 1) > 0 ? count(p) - 1 - i : i;
  return { x: r.x + at * SLICE, y: r.y - up, w: SLICE, h: r.h + up };
}
const slices = (p: Piece): Rect[] => Array.from({ length: count(p) }, (_, i) => slice(p, i));
/** How far a new cake still has to come up. */
function below(p: Piece, time: number): number {
  const t = into(time + SERVE, round(p)), deep = p.rows * TILE + 3 * TILE;
  return t < SERVE ? Math.round(deep * (1 - ease(t / SERVE)) * 100) / 100 : 0;
}

/** Somebody is eating the level, one slice at a time. When the plate is empty, the next cake is served. */
export const cake: PieceDef<State> = {
  type: 'landmark.cake', name: 'Hungry fork', role: 'support', danger: 0.2, home: 'sugar-rush',
  size: { cols: 12, rows: 4 }, minSize: { cols: 4, rows: 2 }, maxSize: { cols: 28, rows: 8 },
  params: [
    { key: 'bite', label: 'One slice every', min: 0.25, max: 1.5, step: 0.05, default: 0.45, unit: 's' },
    { key: 'rest', label: 'Whole for', min: 0.5, max: 4, step: 0.25, default: 1.5, unit: 's' },
    { key: 'from', label: 'Eats from (1 = the right, -1 = the left)', min: -1, max: 1, step: 2, default: 1 },
  ],
  reach: p => slices(p).reduce(around),
  occupies: slices,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const t = into(s.t + SERVE, round(piece)), off = below(piece, s.t), vy = t < SERVE ? (off - below(piece, s.t - STEP)) / STEP : 0;
    return slices(piece).flatMap((r, i): Collider[] =>
      (t < eaten(piece, i) && off < r.h ? [box({ ...r, y: r.y + off, h: r.h - off }, 'solid', { part: i, vy: Math.min(0, vy) })] : []));
  },
  draw: (g, { piece, state: s }, view) => {
    const t = into(s.t + SERVE, round(piece)), off = below(piece, s.t), all = slices(piece);
    all.forEach((r, i) => {
      const left = eaten(piece, i) - t;
      if (left <= 0) return;
      const warn = left < WARN, open = (n: number) => n < 0 || n >= all.length || t >= eaten(piece, n);
      const [a, b] = param(piece, 'from', 1) > 0 ? [i + 1, i - 1] : [i - 1, i + 1];
      const step = (n: number) => (open(n) ? HEIGHT : Math.max(0, all[n]!.y - r.y));
      drawSlice(g, r, off + (warn && left < 0.4 ? shake(view, i) : 0), i, warn, step(a), step(b));
    });
    // the plate the crumbs stay on
    const r = pieceRect(piece);
    for (let i = 0; i < r.w / 6; i++) if (noise(i, 3) < 0.6) px(g, noise(i, 4) < 0.5 ? CREAM : SPONGE[0], r.x + i * 6 + noise(i, 5) * 4, r.y + r.h - 2, 3, 2);
    for (let i = 0; i < all.length; i++) {
      const since = t - eaten(piece, i);
      if (since > -STAB && since < STAB) drawFork(g, all[i]!, since, i);
    }
  },
};

/** Chocolate with mint cream, so that nobody takes it for the ground. */
const SPONGE = ['#7a4630', '#5c3224', '#40211a'] as const, CREAM = '#cfeed8', MINT = '#93cfae';

/** `left` and `right`: px of its sides that are covered by the slices next to it, counted from its top down to them. */
function drawSlice(g: G, r: Rect, off: number, seed: number, warn: boolean, left: number, right: number): void {
  const x = r.x, y = Math.round(r.y + off), h = r.y + r.h - y;
  if (h <= 0) return;
  px(g, T.outline, x - 1, y - 1, r.w + 2, 3);
  px(g, SPONGE[0], x, y, r.w, h);
  for (let d = 14; d < h; d += 22) { // layers: sponge, then cream
    ditherRect(g, { x, y: y + d - 6, w: r.w, h: 6 }, SPONGE[1], 0.5);
    px(g, CREAM, x, y + d, r.w, 4);
    px(g, SPONGE[2], x, y + d + 4, r.w, 1);
  }
  if (h > 30) ditherRect(g, { x, y: y + 30, w: r.w, h: h - 30 }, SPONGE[2], 0.25);
  for (let i = 0; i < 10; i++) px(g, SPONGE[1], x + noise(i, seed) * (r.w - 2), y + 14 + noise(i, seed + 9) * Math.max(0, h - 18), 2, 1);
  // icing that ran down, with sprinkles
  for (let i = 0; i < r.w / 4; i++) {
    const drip = 7 + Math.floor(noise(i, seed + 20) * 6);
    px(g, SPONGE[2], x + i * 4, y + drip, 4, 1);
    px(g, MINT, x + i * 4, y, 4, drip);
    px(g, CREAM, x + i * 4, y, 4, drip - 3);
  }
  for (let i = 0; i < 4; i++) px(g, ['#e88aaa', '#a85a80', '#f3cd7c', '#ffffff'][i]!, x + 3 + noise(i, seed + 30) * (r.w - 8), y + 3 + noise(i, seed + 31) * 3, 3, 1);
  // where it was cut
  for (const [side, tall] of [[x - 1, left], [x + r.w, right]] as const) if (tall > 0) px(g, T.outline, side, y, 1, Math.min(h, tall));
  if (left > 0) px(g, CREAM, x, y + 2, 1, Math.max(0, Math.min(h, left) - 2));
  if (right > 0) px(g, SPONGE[2], x + r.w - 1, y + 2, 1, Math.max(0, Math.min(h, right) - 2));
  for (let i = 0; i < r.w; i += 4) px(g, !warn ? T.edge : (i >> 2) % 2 ? COLOR.night : COLOR.ink, x + i, y, 4, 2);
}

const STEEL = ['#ffffff', '#c3c3d4', '#85859c'] as const;

/** `since` < 0: on its way down. After that it takes a bite along. */
function drawFork(g: G, r: Rect, since: number, seed: number): void {
  const far = Math.abs(since) / STAB, mid = r.x + r.w / 2, tip = Math.round(r.y + 14 - far * far * (r.y + 60));
  if (since >= 0) { // the bite
    const y = tip - 14;
    px(g, T.outline, mid - 13, y - 1, 26, 20);
    px(g, SPONGE[0], mid - 12, y, 24, 18);
    px(g, CREAM, mid - 12, y + 10, 24, 3);
    px(g, MINT, mid - 12, y, 24, 6);
    px(g, CREAM, mid - 12, y, 24, 4);
    for (let i = 0; i < 6; i++) px(g, i % 2 ? CREAM : SPONGE[0], mid - 14 + noise(i, seed) * 28, r.y + 20 + since * (60 + noise(i, seed + 1) * 160), 2, 2);
  }
  for (const [dx, w] of [[-10, 4], [-2, 4], [6, 4]] as const) { // its prongs
    px(g, T.outline, mid + dx - 1, tip - 26, w + 2, 27);
    px(g, STEEL[1], mid + dx, tip - 26, w, 25);
    px(g, STEEL[0], mid + dx, tip - 26, 1, 25);
  }
  px(g, T.outline, mid - 11, tip - 35, 22, 11);
  px(g, STEEL[1], mid - 10, tip - 34, 20, 9);
  px(g, STEEL[0], mid - 10, tip - 34, 20, 2);
  px(g, STEEL[2], mid - 10, tip - 27, 20, 2);
  if (tip > 35) {
    px(g, T.outline, mid - 4, 0, 8, tip - 34);
    px(g, STEEL[1], mid - 3, 0, 6, tip - 34);
    px(g, STEEL[0], mid - 3, 0, 1, tip - 34);
    px(g, STEEL[2], mid + 2, 0, 1, tip - 34);
  }
}
