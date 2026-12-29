import type { Piece, PieceDef, Rect } from '../../core/types';
import { TILE } from '../../core/constants';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { ease, into, PHASE, PLANK, plankRect } from '../platforms/common';
import { dot, px } from '../platforms/look';

type State = { t: number };

const FORM = 0.3; // s in which a tile of light gathers before it holds, and in which it falls apart

const long = (p: Piece) => Math.round(param(p, 'long', 6));
const speed = (p: Piece) => param(p, 'speed', 6);
/** How many tiles the light has come. The whole round includes the darkness at the end. */
function front(p: Piece, t: number): number {
  const round = (p.cols + long(p)) / speed(p) + param(p, 'rest', 0.7);
  return into(t + param(p, 'phase', 0) * round, round) * speed(p) + 1;
}
const turned = (p: Piece) => param(p, 'way', 1) < 0;

/** The tiles that hold right now, as one plank. */
function bridge(p: Piece, t: number): Rect | null {
  const to = Math.min(p.cols, Math.floor(front(p, t))), from = Math.max(0, Math.floor(front(p, t)) - long(p)), r = plankRect(p);
  if (to <= from) return null;
  return { x: r.x + (turned(p) ? p.cols - to : from) * TILE, y: r.y, w: (to - from) * TILE, h: PLANK };
}

/** A bridge made of light that runs across the gap, and is gone behind you as fast as it grows ahead. */
export const daybreak: PieceDef<State> = {
  type: 'landmark.daybreak', name: 'Bridge of light', role: 'support', danger: 0.1, home: 'first-light',
  size: { cols: 8, rows: 1 }, minSize: { cols: 5, rows: 1 }, maxSize: { cols: 24, rows: 1 },
  params: [
    { key: 'long', label: 'Length of the bridge', min: 3, max: 12, step: 1, default: 6, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 3, max: 9, step: 0.5, default: 6, unit: 'tiles/s' },
    { key: 'rest', label: 'Dark for', min: 0, max: 3, step: 0.1, default: 0.7, unit: 's' },
    { key: 'way', label: 'Runs (1 right, -1 left)', min: -1, max: 1, step: 2, default: 1 },
    PHASE,
  ],
  reach: plankRect,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => { const r = bridge(piece, s.t); return r ? [box(r, 'oneway')] : []; },
  draw: (g, { piece, state: s }, view) => {
    const r = plankRect(piece), at = front(piece, s.t), size = long(piece);
    for (let k = 0; k < piece.cols; k++) {
      const x = r.x + (turned(piece) ? piece.cols - 1 - k : k) * TILE, age = (at - 1 - k) / speed(piece), left = (k + size + 1 - at) / speed(piece);
      const holds = at >= k + 1 && Math.floor(at) - size <= k;
      if (holds) {
        const fade = Math.min(1, left / FORM);
        lightTile(g, x, r.y, ease(Math.max(0.4, fade)), left < FORM * 1.6 && (x >> 2) % 2 === 0);
        if (age < 0.12 && !view.calm) px(g, COLOR.ink, x + 1, r.y - 3, TILE - 2, 2);
      } else {
        dot(g, x + 7, r.y + 2);
        if (age < 0 && age > -FORM) ghost(g, x, r.y, 1 + age / FORM, k);
        else if (left < 0 && left > -FORM) ghost(g, x, r.y, 0.7 * (1 + left / FORM), k, -left / FORM);
      }
      // rays below it
      if (holds) for (let i = 0; i < 3; i++) {
        const tall = 6 + Math.round(noise(k, i) * 12 * Math.min(1, left * 2));
        for (let y = 0; y < tall; y += 2) px(g, y < 5 ? COLOR.gold : COLOR.orange, x + 2 + i * 5, r.y + PLANK + 2 + y, 1, 1);
      }
    }
  },
};

/** One tile of light: hot on top, thinning out below. */
function lightTile(g: CanvasRenderingContext2D, x: number, y: number, whole: number, warn: boolean): void {
  px(g, T.outline, x, y - 1, TILE, 1);
  px(g, T.outline, x, y + PLANK, TILE, 1);
  px(g, T.edge, x, y, TILE, 2);
  if (warn) for (let i = 0; i < TILE; i += 8) px(g, COLOR.night, x + i, y, 4, 2);
  for (let dy = 2; dy < PLANK; dy++) for (let dx = 0; dx < TILE; dx++) {
    if (bayer((x + dx) & 7, (y + dy) & 7) < whole) px(g, dy < 4 ? COLOR.ink : COLOR.gold, x + dx, y + dy);
  }
}
/** Sparks where a tile is about to be, or has just been. */
function ghost(g: CanvasRenderingContext2D, x: number, y: number, much: number, seed: number, fall = 0): void {
  for (let i = 0; i < 14; i++) if (noise(i, seed) < much) {
    px(g, i % 3 ? COLOR.gold : COLOR.ink, x + noise(i, seed + 40) * 14, y + noise(i, seed + 80) * PLANK + fall * 14 * noise(i, seed + 9), 2, 1);
  }
}
