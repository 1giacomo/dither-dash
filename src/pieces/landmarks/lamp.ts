import type { Collider, Piece, PieceDef, Rect, Vec } from '../../core/types';
import { HEIGHT, TILE, WIDTH } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { bayer, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, into, PHASE, PLANK, TURN, turnOf } from '../platforms/common';
import { px } from '../platforms/look';
import { middle, type G } from './parts';

type State = { t: number };

/** The rocks: middle and top, in tiles from the lamp, from one side over the lighthouse to the other. */
const ROCKS = [
  [-14, 4], [-16.2, 1.4], [-13.2, -1.2], [-9.9, -3.4], [-6.6, -5.2], [-3.3, -6.6], [0, -7.3],
  [3.3, -6.6], [6.6, -5.2], [9.9, -3.4], [13.2, -1.2], [16.2, 1.4], [14, 4],
] as const;
const SIZE = { w: 40, h: 11 };
const HALF = 0.28;        // rad, half of the beam
const WARN = 0.6;         // s of flickering before the last glow is gone

const lap = (p: Piece) => param(p, 'lap', 10);
const beams = (p: Piece) => Math.round(param(p, 'beams', 2));
/** Rocks count from the side where the light comes from. */
const order = (p: Piece, i: number) => (turnOf(p) > 0 ? i : ROCKS.length - 1 - i);
function rock(p: Piece, i: number): Rect {
  const c = middle(pieceRect(p)), [x, y] = ROCKS[order(p, i)]!;
  return { x: c.x + x * TILE - SIZE.w / 2, y: c.y + y * TILE, w: SIZE.w, h: PLANK };
}
const count = (p: Piece) => Math.min(ROCKS.length, Math.round(param(p, 'rocks', ROCKS.length)));
/** Where the first beam points, in rad. Grows clockwise, 0 is to the right. */
const beam = (p: Piece, t: number) => Math.PI * 0.75 * (turnOf(p) > 0 ? 1 : -1) + (turnOf(p) > 0 ? 0 : Math.PI) + turnOf(p) * (t / lap(p) + param(p, 'phase', 0)) * 2 * Math.PI;
const towards = (p: Piece, i: number): number => { const [x, y] = ROCKS[order(p, i)]!; return Math.atan2(y + SIZE.h / 2 / TILE, x); };

/** Seconds until a rock is gone, while there is light on it or in it. 0 = gone. */
function glow(p: Piece, t: number, i: number): number {
  const apart = (2 * Math.PI) / beams(p), speed = (2 * Math.PI) / lap(p), last = param(p, 'glow', 1);
  // how far a beam has gone past the moment it first touched this rock
  const past = into((beam(p, t) - towards(p, i)) * turnOf(p) + HALF, apart);
  return Math.max(0, (2 * HALF - past) / speed + last);
}

/** Rocks in a black sea that only hold while the light is in them. Follow the beam over the lighthouse. */
export const lamp: PieceDef<State> = {
  type: 'landmark.lamp', name: 'Lighthouse', role: 'support', danger: 0.2, home: 'lights-out',
  size: { cols: 2, rows: 2 },
  params: [
    { key: 'lap', label: 'Light goes round in', min: 6, max: 24, step: 1, default: 10, unit: 's' },
    { key: 'beams', label: 'Beams', min: 1, max: 3, step: 1, default: 2 },
    { key: 'glow', label: 'A rock glows on for', min: 0.6, max: 3, step: 0.1, default: 1, unit: 's' },
    { key: 'rocks', label: 'Rocks', min: 1, max: ROCKS.length, step: 1, default: ROCKS.length },
    TURN, PHASE,
  ],
  reach: p => Array.from({ length: count(p) }, (_, i) => rock(p, i)).reduce(around, pieceRect(p)),
  occupies: p => [pieceRect(p), ...Array.from({ length: count(p) }, (_, i) => ({ ...rock(p, i), h: SIZE.h }))],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const out: Collider[] = [box(pieceRect(piece), 'solid', { part: ROCKS.length })];
    for (let i = 0; i < count(piece); i++) if (glow(piece, s.t, i) > 0) out.push(box(rock(piece, i), 'oneway', { part: i }));
    return out;
  },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), c = middle(r);
    for (let k = 0; k < beams(piece); k++) {
      const a = beam(piece, s.t) + (k * 2 * Math.PI) / beams(piece);
      wedge(g, c, a, HALF, 0.16, view.bottom);
      wedge(g, c, a, HALF * 0.6, 0.22, view.bottom);
    }
    for (let i = 0; i < count(piece); i++) {
      const left = glow(piece, s.t, i);
      drawRock(g, rock(piece, i), i, left > 0, left < WARN && (view.calm || Math.floor(view.time * 10) % 2 === 0));
    }
    lantern(g, r, beam(piece, s.t));
  },
};

const LIGHT = ['#fff6cf', '#f2dc8a', '#c9a24a'] as const;

/** Everything between two directions, row by row. */
function wedge(g: G, c: Vec, a: number, half: number, amount: number, bottom = HEIGHT): void {
  const [ax, ay, bx, by] = [Math.cos(a - half), Math.sin(a - half), Math.cos(a + half), Math.sin(a + half)];
  for (let y = 0; y < bottom; y += 4) {
    const dy = y + 2 - c.y;
    let lo = -c.x, hi = WIDTH - c.x;
    // to the right of the first direction, to the left of the second one
    for (const [k, m] of [[-ay, -ax * dy], [by, bx * dy]] as const) {
      if (Math.abs(k) < 1e-6) { if (m > 0) hi = lo; continue; }
      if (k > 0) lo = Math.max(lo, m / k); else hi = Math.min(hi, m / k);
    }
    if (hi - lo >= 1) ditherRect(g, { x: Math.round(c.x + lo), y, w: Math.round(hi - lo), h: 4 }, LIGHT[1], amount);
  }
}

const deep = (seed: number, x: number): number => Math.max(3, Math.round(SIZE.h * (1 - Math.abs((x + 0.5) / SIZE.w - 0.5) ** 2 * 3) - noise(x >> 2, seed + 40) * 3));
function drawRock(g: G, r: Rect, seed: number, lit: boolean, blink: boolean): void {
  const x0 = Math.round(r.x), y0 = Math.round(r.y);
  if (!lit) { // one sees that there is something, and no more
    for (let x = 0; x < SIZE.w; x += 5) { px(g, T.line, x0 + x, y0, 2, 1); px(g, T.dark, x0 + x, y0 + deep(seed, x) - 1, 2, 1); }
    return;
  }
  for (let x = -1; x <= SIZE.w; x++) px(g, T.outline, x0 + x, y0 - 1, 1, x < 0 || x === SIZE.w ? 5 : deep(seed, x) + 2);
  for (let x = 0; x < SIZE.w; x++) for (let y = 2; y < deep(seed, x); y++) {
    const level = (y / SIZE.h) * 2.4 + (noise((x + seed * 9) >> 2, y >> 1) < 0.25 ? 0.7 : 0);
    px(g, [LIGHT[1], LIGHT[2], T.mid, T.dark][Math.min(3, Math.floor(level + bayer(x & 7, y & 7)))]!, x0 + x, y0 + y);
  }
  for (let x = 0; x < SIZE.w; x += 4) px(g, blink ? ((x >> 2) % 2 ? COLOR.night : COLOR.ink) : T.edge, x0 + x, y0, 4, 2);
}

/** The glass house on top of the tower. Its roof holds you. */
function lantern(g: G, r: Rect, a: number): void {
  px(g, T.outline, r.x - 3, r.y - 1, r.w + 6, r.h + 1);
  px(g, T.deep, r.x, r.y + 7, r.w, r.h - 7);
  px(g, LIGHT[2], r.x + 3, r.y + 8, r.w - 6, 17);
  ditherRect(g, { x: r.x + 3, y: r.y + 8, w: r.w - 6, h: 17 }, LIGHT[1], 0.6);
  // the lamp turns: one sees its bright side come by
  const turn = Math.abs(Math.sin(a)), w = Math.round(6 + 10 * turn);
  px(g, LIGHT[0], r.x + r.w / 2 - Math.round(w / 2), r.y + 10, w, 13);
  for (const x of [2, 10, 20, 28]) px(g, T.outline, r.x + x, r.y + 7, 2, 19);
  px(g, T.outline, r.x - 4, r.y + 25, r.w + 8, 7);
  px(g, T.mid, r.x - 3, r.y + 26, r.w + 6, 5);
  px(g, T.light, r.x - 3, r.y + 26, r.w + 6, 1);
  px(g, '#b8623a', r.x, r.y + 2, r.w, 5);
  px(g, '#7d3f28', r.x, r.y + 5, r.w, 2);
  px(g, T.edge, r.x, r.y, r.w, 2);
}
