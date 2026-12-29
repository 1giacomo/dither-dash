import type { Piece, PieceDef, Rect } from '../../core/types';
import { PLAYER_H, PLAYER_W } from '../../core/constants';
import { overlaps, pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { TUNING } from '../../motion/tuning';
import { launchFor } from '../gadgets/parts';
import { box, param } from '../kit';
import { ease, into, PHASE, tiles } from '../platforms/common';
import { px } from '../platforms/look';

type State = { t: number };

const JET = 24;          // px, how wide the stream is
const RISE = 0.25;       // s, it shoots out
const SINK = 0.35;       // s, it runs dry
const RUMBLE = 0.7;      // s, the can shakes before it bursts
const GRIP = 30;         // per second, how quickly one takes on its speed
const MOST = 5200;       // px/s², and the hardest it pushes: a fall turns round in a tenth of a second

const rest = (p: Piece) => param(p, 'rest', 1.5);
const hold = (p: Piece) => param(p, 'hold', 1.5);
const round = (p: Piece) => rest(p) + RISE + hold(p) + SINK;
const clock = (p: Piece, time: number) => into(time + param(p, 'phase', 0) * round(p), round(p));
/** How far the stream has come out, in px. */
function height(p: Piece, time: number): number {
  const t = clock(p, time) - rest(p), full = tiles(p, 'high', 6);
  if (t <= 0) return 0;
  if (t < RISE) return full * ease(t / RISE);
  return t < RISE + hold(p) ? full : full * (1 - ease((t - RISE - hold(p)) / SINK));
}
/** The stream. What is drawn here is what pushes. */
const jet = (p: Piece, high: number): Rect => {
  const r = pieceRect(p);
  return { x: r.x + r.w / 2 - JET / 2, y: Math.round(r.y - high), w: JET, h: Math.round(high) };
};

/**
 * Somebody has shaken it. Whoever touches the stream, no matter where, is
 * thrown up with it and flies on from its end. It never pushes sideways, so
 * one steers in it as in any jump.
 */
export const soda: PieceDef<State> = {
  type: 'landmark.soda', name: 'Soda fountain', role: 'support', danger: 0.1, home: 'sugar-rush',
  size: { cols: 2, rows: 3 }, minSize: { cols: 2, rows: 2 }, maxSize: { cols: 2, rows: 6 },
  params: [
    { key: 'high', label: 'Stream', min: 2, max: 10, step: 1, default: 6, unit: 'tiles' },
    { key: 'throw', label: 'Throws you on', min: 1, max: 6, step: 0.5, default: 4, unit: 'tiles' },
    { key: 'rest', label: 'Quiet for', min: 0.75, max: 4, step: 0.25, default: 1.5, unit: 's' },
    { key: 'hold', label: 'Spritzes for', min: 0.5, max: 4, step: 0.25, default: 1.5, unit: 's' },
    PHASE,
  ],
  reach: p => { const r = pieceRect(p), high = tiles(p, 'high', 6); return { x: r.x, y: r.y - high, w: r.w, h: r.h + high }; },
  occupies: p => [pieceRect(p), jet(p, tiles(p, 'high', 6))],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece }) => [box(pieceRect(piece), 'solid')],
  force: ({ piece, state: s }, player) => {
    const j = jet(piece, height(piece, s.t));
    // whoever stands on the can has their feet right at the bottom of it
    if (!j.h || !overlaps(j, { x: player.x, y: player.y, w: PLAYER_W, h: PLAYER_H })) return null;
    const missing = player.vy + launchFor(param(piece, 'throw', 4));
    return missing > 0 ? { x: 0, y: -Math.min(MOST, missing * GRIP + TUNING.gravity) } : null;
  },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), t = clock(piece, s.t), j = jet(piece, height(piece, s.t)), mid = r.x + r.w / 2;
    const soon = t > rest(piece) - RUMBLE && t <= rest(piece), shake = soon && !view.calm ? (Math.floor(view.time * 24) % 2) * 2 - 1 : 0;
    // how far it goes
    const end = Math.round(r.y - tiles(piece, 'high', 6));
    if (j.y - end > 6) for (const x of [j.x, j.x + JET - 4]) { px(g, T.outline, x, end + 1, 4, 2); px(g, T.line, x, end, 4, 2); }
    if (j.h > 0) stream(g, j, param(piece, 'throw', 4), view.calm ? 0 : view.time, piece.id, view.calm);
    can(g, r, shake);
    if (soon) for (let i = 0; i < 6; i++) { // it hisses first
      const up = view.calm ? noise(i, 1) : (noise(i, 1) + view.time * 3) % 1;
      px(g, FOAM[2], mid - 8 + noise(i, 2) * 16, r.y - 2 - up * 10, 2, 2);
    }
  },
};

const FOAM = ['#fff4e2', '#f6dcc0', '#ffffff'] as const;
/** Grape: nothing else on the table is violet. */
const TIN = ['#8d5aa8', '#5b3478', '#c79bdc'] as const;

function stream(g: CanvasRenderingContext2D, j: Rect, high: number, time: number, seed: number, calm: boolean): void {
  px(g, T.outline, j.x - 1, j.y - 1, j.w + 2, j.h + 1);
  px(g, TIN[2], j.x, j.y, j.w, j.h);
  ditherRect(g, { x: j.x + 6, y: j.y, w: j.w - 12, h: j.h }, TIN[0], 0.4);
  // it runs up as fast as it takes you along
  const speed = launchFor(high) * 0.7;
  for (let i = 0; i < j.h / 3; i++) {
    const long = 4 + Math.floor(noise(i, seed) * 12), way = (noise(i, seed + 1) * (j.h + long) + time * speed * (0.8 + noise(i, seed + 2) * 0.4)) % (j.h + long);
    const from = Math.round(j.y + j.h - way), top = Math.max(j.y, from), bottom = Math.min(j.y + j.h, from + long);
    if (bottom > top) px(g, FOAM[i % 3 ? 2 : 0], j.x + 2 + Math.floor(noise(i, seed + 3) * (j.w - 5)), top, i % 4 ? 2 : 3, bottom - top);
  }
  // froth along both sides, in lumps that run up with it
  for (let y = 0; y < j.h; y++) {
    const lump = (y + Math.floor(time * speed)) % 11, wide = lump < 7 ? 3 : 2;
    px(g, FOAM[2], j.x, j.y + y, wide, 1);
    px(g, FOAM[2], j.x + j.w - (lump > 3 ? 3 : 2), j.y + y, lump > 3 ? 3 : 2, 1);
  }
  // foam at its end, no wider than what pushes
  for (let i = 0; i < 4; i++) {
    const bob = calm ? i % 2 : Math.round(1.5 + 1.5 * Math.sin(time * 14 + i * 2));
    px(g, FOAM[2], j.x + i * 6, j.y, 6, Math.min(j.h, 7 + bob * 2));
    px(g, FOAM[1], j.x + i * 6 + 1, j.y + 3, 3, Math.min(Math.max(0, j.h - 3), 2));
  }
  // drops fly on, as the player will
  if (!calm) for (let i = 0; i < 12; i++) {
    const u = (time * (0.9 + noise(i, seed + 5) * 0.5) + noise(i, seed + 6)) % 1, side = (noise(i, seed + 7) - 0.5) * 70;
    px(g, i % 3 ? COLOR.ink : TIN[2], j.x + j.w / 2 + side * u, j.y - 4 * u * (1 - u) * high * 13 + u * u * 26, 2, 2);
  }
}

function can(g: CanvasRenderingContext2D, r: Rect, shake: number): void {
  const x = r.x + shake, w = r.w, h = r.h;
  px(g, T.outline, x - 1, r.y - 1, w + 2, h + 2);
  px(g, TIN[0], x, r.y, w, h);
  px(g, TIN[2], x + 3, r.y + 7, 3, h - 13);
  ditherRect(g, { x: x + w - 11, y: r.y + 6, w: 11, h: h - 11 }, TIN[1], 0.7);
  // the lid one stands on, and the rim at the foot
  px(g, T.edge, x, r.y, w, 2);
  px(g, FOAM[1], x, r.y + 2, w, 2);
  px(g, TIN[1], x, r.y + 4, w, 1);
  px(g, FOAM[1], x + 2, r.y + h - 4, w - 4, 2);
  px(g, TIN[1], x, r.y + h - 2, w, 2);
  if (h >= 32) {
    const y = r.y + Math.floor(h / 2) - 7;
    px(g, FOAM[0], x, y, w, 14);
    px(g, '#f3cd7c', x, y, w, 2);
    px(g, '#f3cd7c', x, y + 12, w, 2);
    drawText(g, 'FIZZ', x + w / 2, y + 5, TIN[1], 1, 'center');
  }
}
