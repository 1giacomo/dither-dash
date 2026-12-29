import type { Piece, PieceDef, Rect } from '../../core/types';
import { STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, ease, into, PHASE, PLANK, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import { ride } from './parts';

type State = { t: number };

const CAP = 42;         // px, the foam one stands on
const RISE = 0.9, SINK = 1.6, RUMBLE = 0.6; // s

const round = (p: Piece) => param(p, 'rest', 1.5) + RISE + param(p, 'hold', 1.5) + SINK;
/** How far the foam has come out, in px. */
function height(p: Piece, time: number): number {
  const t = into(time + param(p, 'phase', 0) * round(p), round(p)) - param(p, 'rest', 1.5), hold = param(p, 'hold', 1.5), full = tiles(p, 'high', 6);
  if (t < 0) return 0;
  if (t < RISE) return full * ease(t / RISE);
  if (t < RISE + hold) return full;
  return full * (1 - ease((t - RISE - hold) / SINK));
}
const cap = (p: Piece, high: number): Rect => {
  const r = pieceRect(p);
  return { x: r.x + r.w / 2 - CAP / 2, y: r.y - high, w: CAP, h: PLANK };
};
const bottle = (p: Piece): Rect => { const r = pieceRect(p); return { x: r.x + 2, y: r.y + 14, w: r.w - 4, h: r.h - 14 }; };

/** Somebody has put a mint into it. The foam carries you up, and then there is less and less of it. */
export const soda: PieceDef<State> = {
  type: 'landmark.soda', name: 'Soda fountain', role: 'support', danger: 0.1, home: 'sugar-rush',
  size: { cols: 2, rows: 3 }, minSize: { cols: 2, rows: 2 }, maxSize: { cols: 2, rows: 6 },
  params: [
    { key: 'high', label: 'Foam rises', min: 2, max: 10, step: 1, default: 5, unit: 'tiles' },
    { key: 'rest', label: 'Quiet for', min: 1, max: 4, step: 0.25, default: 1.5, unit: 's' },
    { key: 'hold', label: 'Stays up for', min: 0.5, max: 4, step: 0.25, default: 1.5, unit: 's' },
    PHASE,
  ],
  reach: p => [cap(p, tiles(p, 'high', 6)), cap(p, 0)].reduce(around, pieceRect(p)),
  occupies: p => [pieceRect(p), around(cap(p, tiles(p, 'high', 6)), cap(p, 0))],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => [
    ride(cap(piece, height(piece, s.t)), cap(piece, height(piece, s.t - STEP))),
    box(bottle(piece), 'solid', { part: 1 }),
  ],
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), high = height(piece, s.t), top = cap(piece, high), mid = r.x + r.w / 2, y = Math.round(top.y);
    const t = into(s.t + param(piece, 'phase', 0) * round(piece), round(piece)), soon = t > param(piece, 'rest', 1.5) - RUMBLE && high === 0;
    const shake = soon && !view.calm ? (Math.floor(view.time * 24) % 2) * 2 - 1 : 0, b = bottle(piece), left = b.x + shake;
    // how far it goes
    const end = Math.round(r.y - tiles(piece, 'high', 6));
    for (const x of [mid - 12, mid + 8]) if (y - end > 6) { px(g, T.outline, x, end + 1, 4, 2); px(g, T.line, x, end, 4, 2); }
    // the jet
    const from = y + PLANK, long = Math.round(r.y + 6) - from;
    if (long > 0) {
      px(g, T.outline, mid - 8, from, 16, long);
      px(g, FOAM[1], mid - 7, from, 14, long);
      for (let i = 0; i < long / 3; i++) {
        const up = view.calm ? noise(i, 5) : (noise(i, 5) + view.time * (0.8 + noise(i, 6))) % 1;
        px(g, i % 3 ? FOAM[0] : FOAM[2], mid - 6 + Math.floor(noise(i, 7) * 11), from + (1 - up) * (long - 3), 2, 3);
      }
    }
    // the bottle: a neck, shoulders, a label
    const body = b.y + 8, h = b.y + b.h - body;
    px(g, T.outline, mid - 7 + shake, r.y + 5, 14, 9);
    px(g, GLASS[0], mid - 6 + shake, r.y + 6, 12, 8);
    px(g, GLASS[2], mid - 6 + shake, r.y + 6, 12, 2);
    px(g, GLASS[1], mid + 2 + shake, r.y + 8, 4, 6);
    px(g, T.outline, left - 1, b.y - 1, b.w + 2, b.h + 1);
    px(g, GLASS[0], left, b.y, b.w, b.h);
    ditherRect(g, { x: left + b.w - 10, y: b.y + 2, w: 10, h: b.h - 2 }, GLASS[1], 0.7);
    for (let i = 0; i < b.w; i += 4) px(g, GLASS[1], left + i, b.y + b.h - 5, 2, 5); // ribs at the foot
    px(g, T.edge, left, b.y, b.w, 2);
    px(g, GLASS[1], left, b.y + 2, b.w, 1);
    px(g, GLASS[2], left + 3, b.y + 5, 2, b.h - 9);
    if (h > 14) {
      px(g, FOAM[0], left, body + 3, b.w, 14);
      px(g, '#f3cd7c', left, body + 3, b.w, 2);
      px(g, '#f3cd7c', left, body + 15, b.w, 2);
      drawText(g, 'FIZZ', left + b.w / 2, body + 8, GLASS[1], 1, 'center');
    }
    for (let i = 0; i < 5; i++) { // bubbles inside, more of them before it starts
      const up = view.calm ? noise(i, 1) : (noise(i, 1) + view.time * (soon ? 2.4 : 0.5)) % 1;
      if (i < 2 || soon) px(g, GLASS[2], left + 6 + noise(i, 2) * (b.w - 12), b.y + b.h - 3 - up * (b.h - 8), 2, 2);
    }
    // the foam on top: a bright edge, and drops at its rim
    const x = Math.round(top.x) + (high ? 0 : shake);
    px(g, T.outline, x - 1, y - 1, CAP + 2, PLANK + 2);
    px(g, FOAM[1], x, y, CAP, PLANK);
    px(g, T.edge, x, y, CAP, 2);
    for (let i = 0; i < 7; i++) {
      const drip = 2 + Math.floor(noise(i, 9) * 4) + (view.calm ? 0 : Math.round(Math.sin(view.time * 5 + i * 2)));
      px(g, T.outline, x + i * 6 - 1, y + PLANK, 8, drip + 1);
    }
    for (let i = 0; i < 7; i++) {
      const drip = 2 + Math.floor(noise(i, 9) * 4) + (view.calm ? 0 : Math.round(Math.sin(view.time * 5 + i * 2)));
      px(g, i % 2 ? FOAM[1] : FOAM[2], x + i * 6, y + PLANK - 1, 6, drip + 1);
    }
    if (high > 0 && t < param(piece, 'rest', 1.5) + RISE + 0.2 && !view.calm) for (let i = 0; i < 8; i++) { // spray
      const out = (noise(i, 3) - 0.5) * 60, fly = (view.time * 3 + noise(i, 4)) % 1;
      px(g, COLOR.ink, mid + out * (0.6 + fly * 0.6), y - 8 * Math.sin(fly * Math.PI) + fly * 12, 2, 2);
    }
  },
};

const FOAM = ['#fff4e2', '#f6dcc0', '#ffffff'] as const;
/** Grape: nothing else on the table is violet. */
const GLASS = ['#8d5aa8', '#5b3478', '#c79bdc'] as const;
