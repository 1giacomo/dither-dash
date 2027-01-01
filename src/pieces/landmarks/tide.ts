import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, ease, into, PHASE, PLANK, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import { ride, type G } from './parts';

type State = { t: number };

const HULL = 14;         // px, a boat from its deck to its keel
const FLOATS = 10;       // px, the deck above the water
const SAFE = 4;          // px below the surface before it is deadly
const RISES = 0.2, HIGH = 0.26, FALLS = 0.2; // parts of a round. The rest of it the sea is gone

const round = (p: Piece) => param(p, 'round', 12);
const floor = (p: Piece) => { const r = pieceRect(p); return r.y + r.h; };
/** 0 = the sea is gone, 1 = high tide. */
function flood(p: Piece, time: number): number {
  const u = into(time / round(p) + param(p, 'phase', 0), 1), low = 1 - RISES - HIGH - FALLS;
  if (u < low) return 0;
  if (u < low + RISES) return ease((u - low) / RISES);
  if (u < 1 - FALLS) return 1;
  return 1 - ease((u - 1 + FALLS) / FALLS);
}
const surface = (p: Piece, time: number) => floor(p) + 6 - (tiles(p, 'high', 7) + 6) * flood(p, time);
const deckAt = (p: Piece, water: number) => Math.min(floor(p) - HULL, water - FLOATS);
/** Offsets of the boats from the piece, in px. */
const boats = (p: Piece): number[] => { const other = tiles(p, 'other', 9); return other ? [0, other] : [0]; };
const deck = (p: Piece, off: number, water: number): Rect => { const r = pieceRect(p); return { x: r.x + off, y: deckAt(p, water), w: r.w, h: PLANK }; };
function sea(p: Piece, water: number): Rect {
  const r = pieceRect(p), x = r.x - tiles(p, 'left', 2), y = water + SAFE;
  return { x, y, w: r.x + r.w + tiles(p, 'right', 10) - x, h: floor(p) - y };
}
const full = (p: Piece) => floor(p) - tiles(p, 'high', 7);

/** The sea comes and goes. High up its boats take you over it, and when it is gone you run across the sand. */
export const tide: PieceDef<State> = {
  type: 'landmark.tide', name: 'Tide with boats', role: 'support', danger: 0.3, home: 'low-tide',
  size: { cols: 3, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'high', label: 'Rises by', min: 3, max: 10, step: 0.5, default: 7, unit: 'tiles' },
    { key: 'round', label: 'Comes back every', min: 8, max: 24, step: 1, default: 12, unit: 's' },
    { key: 'other', label: 'To the other boat (0 = there is none)', min: -20, max: 20, step: 1, default: 9, unit: 'tiles' },
    { key: 'left', label: 'Sea to the left', min: 0, max: 36, step: 1, default: 2, unit: 'tiles' },
    { key: 'right', label: 'Sea to the right', min: 0, max: 36, step: 1, default: 12, unit: 'tiles' },
    PHASE,
  ],
  reach: p => [sea(p, full(p)), ...boats(p).map(off => deck(p, off, full(p)))].reduce(around),
  // other things may well stand in the water: only the boats need their way free
  occupies: p => boats(p).map(off => { const top = deck(p, off, full(p)); return { ...top, h: floor(p) - top.y }; }),
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const now = surface(piece, s.t), was = surface(piece, s.t - STEP), wet = sea(piece, now);
    const out: Collider[] = boats(piece).map((off, i) => ride(deck(piece, off, now), deck(piece, off, was), i));
    if (wet.h > 0) out.push(box(wet, 'hazard', { part: 2, vy: (now - was) / STEP, ice: sea(piece, now - SAFE) }));
    return out;
  },
  drawBehind: (g, { piece, state: s }, view) => {
    const wet = sea(piece, surface(piece, s.t) - SAFE), t = view.calm ? 0 : view.time;
    // how high it will come: a wet line on whatever stands in it
    const line = Math.round(full(piece));
    for (let i = 0; i < wet.w; i += 8) if ((i >> 3) % 3 === 0) px(g, T.line, wet.x + i, line, 4, 1);
    if (wet.h > 0) drawSea(g, wet, t);
  },
  draw: (g, { piece, state: s }, view) => {
    const water = surface(piece, s.t), wet = sea(piece, water - SAFE), t = view.calm ? 0 : view.time;
    boats(piece).forEach((off, i) => boat(g, deck(piece, off, water), i, water < floor(piece) - 2 && !view.calm ? Math.sin(t * 2 + i * 2) : 0));
    if (wet.h <= 0) for (let i = 0; i < 7; i++) { // puddles, before it comes back
      const x = wet.x + 8 + noise(i, 3) * (wet.w - 40), w = 8 + Math.floor(noise(i, 4) * 14);
      px(g, SEA[1], x, floor(piece) + 1, w, 1);
      px(g, SEA[0], x + 2, floor(piece), Math.floor(w / 2), 1);
    }
  },
  // the same water once more, thin enough to see what lies in it
  drawFront: (g, { piece, state: s }, view) => {
    const wet = sea(piece, surface(piece, s.t) - SAFE);
    if (wet.h > 0) drawOver(g, wet, view.calm ? 0 : view.time);
  },
};

const SEA = ['#8fd0d8', '#2b6f8f', '#174a68', '#0d2a40'] as const;
/** Where the water begins in one of its columns. */
const wave = (top: number, x: number, time: number) => top + Math.round(Math.sin(x / 19 + time * 2.2) * 1.4 + Math.sin(x / 7 - time * 1.5) * 0.6);
function drawOver(g: G, r: Rect, time: number): void {
  const top = Math.round(r.y), bottom = Math.round(r.y + r.h);
  for (let x = 0; x < r.w; x += 8) {
    const y = wave(top, x, time), h = bottom - y;
    if (h <= 0) continue;
    ditherRect(g, { x: r.x + x, y, w: 8, h }, SEA[2], 0.4);
    if (h > 40) ditherRect(g, { x: r.x + x, y: y + 40, w: 8, h: h - 40 }, SEA[3], 0.25);
    edge(g, r.x + x, y, Math.min(3, h), noise(x >> 3, Math.floor(time * 5)));
  }
}
/** It kills, so it carries the same torn red line as the void. */
function edge(g: G, x: number, y: number, h: number, spark: number): void {
  px(g, SEA[1], x, y + 1, 8, h);
  px(g, spark < 0.55 ? COLOR.red : spark < 0.7 ? COLOR.ink : COLOR.crimson, x, y, 8, 1);
}
function drawSea(g: G, r: Rect, time: number): void {
  const top = Math.round(r.y), bottom = Math.round(r.y + r.h);
  for (let x = 0; x < r.w; x += 8) {
    const y = wave(top, x, time), h = bottom - y;
    if (h <= 0) continue;
    const at = r.x + x, spark = noise(x >> 3, Math.floor(time * 5));
    px(g, SEA[2], at, y, 8, h);
    // darker and darker, down to the floor
    for (const [from, color, amount] of [[8, SEA[3], 0.25], [22, SEA[3], 0.5], [44, SEA[3], 0.5], [70, T.void, 0.25]] as const) {
      if (h > from) ditherRect(g, { x: at, y: y + from, w: 8, h: h - from }, color, amount);
    }
    edge(g, at, y, Math.min(3, h), spark);
    if (spark > 0.8 && h > 8) px(g, COLOR.crimson, at + 1, y + 5, 5, 1);
    if (noise(x >> 3, 5) < 0.3 && h > 24) px(g, SEA[1], at + ((time * 6 + x) % 8), y + 16 + noise(x, 6) * (h - 20), 6, 1);
  }
}

const PAINT = [['#3a8f7a', '#286353'], ['#d9923f', '#98602a']] as const, CLOTH = ['#fff8e6', '#d8cdb4'] as const;
/** The hull below the deck, and a sail that is only for show. */
function boat(g: G, r: Rect, i: number, sway: number): void {
  const [color, shade] = PAINT[i % 2]!, x = r.x, y = Math.round(r.y), w = r.w, mast = x + w / 2 + 4;
  px(g, T.outline, mast - 1, y - 34, 4, 34);
  px(g, '#7a5638', mast, y - 33, 2, 33);
  for (let row = 0; row < 24; row++) {
    const long = Math.round(3 + row * 0.62), lean = Math.round(sway * (row / 24) * 2);
    px(g, T.outline, mast - 3 - long + lean, y - 31 + row, long + 2, 1);
    px(g, row % 8 === 7 ? CLOTH[1] : CLOTH[0], mast - 2 - long + lean, y - 31 + row, long, 1);
  }
  px(g, color, mast + 2, y - 33 + Math.round(sway), 7, 4);
  for (let row = 0; row < HULL; row++) {
    const cut = row < 3 ? 0 : Math.round(((row - 2) / (HULL - 2)) ** 2 * 9);
    px(g, T.outline, x + cut - 1, y + row, w - 2 * cut + 2, 1);
    px(g, row < 6 ? (row === 5 ? CLOTH[1] : '#b98549') : row > 10 ? shade : color, x + cut, y + row, w - 2 * cut, 1);
  }
  px(g, T.outline, x - 1, y - 1, w + 2, 1);
  px(g, T.outline, x + 9, y + HULL, w - 18, 1);
  px(g, T.edge, x, y, w, 2);
  for (let k = TILE / 2; k < w; k += TILE) px(g, '#7a5638', x + k, y + 2, 1, 3);
}
