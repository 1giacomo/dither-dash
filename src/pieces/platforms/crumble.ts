import type { Piece, PieceDef } from '../../core/types';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { PLANK, plankRect } from './common';
import { at, debris, px, shake, trace } from './look';

const WHOLE = 0, CRACKING = 1, GONE = 2;
/** `t` = seconds in this phase. */
type State = { phase: number; t: number };

const holdsFor = (p: Piece) => param(p, 'delay', 0.6);
const awayFor = (p: Piece) => param(p, 'back', 3);

/** Loose stones, 5 to 9 px wide. Every piece breaks in its own places. */
function stones(p: Piece, width: number): { x: number; w: number; low: number }[] {
  const out = [];
  for (let x = 0, i = 0; x < width; i++) {
    let w = 5 + Math.floor(noise(p.id, i) * 5);
    if (width - x - w < 5) w = width - x;
    out.push({ x, w, low: noise(i, p.id) < 0.4 ? 1 : 0 });
    x += w;
  }
  return out;
}

export const crumble: PieceDef<State> = {
  type: 'platform.crumble', name: 'Crumbling platform', role: 'support', danger: 0.15,
  size: { cols: 3, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 6, rows: 1 },
  params: [
    { key: 'delay', label: 'Holds for', min: 0.4, max: 1.6, step: 0.1, default: 0.6, unit: 's' },
    { key: 'back', label: 'Comes back after', min: 1, max: 8, step: 0.5, default: 3, unit: 's' },
  ],
  reach: ownTiles,
  create: () => ({ phase: WHOLE, t: 0 }),
  step: ({ piece, state: s }, dt) => {
    if (s.phase === WHOLE) return;
    s.t += dt;
    if (s.t < (s.phase === CRACKING ? holdsFor(piece) : awayFor(piece))) return;
    s.phase = s.phase === CRACKING ? GONE : WHOLE;
    s.t = 0;
  },
  colliders: rt => rt.state.phase === GONE ? [] : [box(plankRect(rt.piece), 'oneway')],
  onContact: ({ state: s }, contact) => {
    if (s.phase === WHOLE && contact.side === 'bottom') { s.phase = CRACKING; s.t = 0; }
  },
  draw: (g, { piece, state: s }, view) => {
    const r = plankRect(piece);
    if (s.phase === GONE) {
      trace(g, r, 1 - (awayFor(piece) - s.t) / 0.6);
      if (s.t < 0.7) debris(g, r, s.t, piece.id, view);
      return;
    }
    const broken = s.phase === CRACKING ? Math.min(1, s.t / holdsFor(piece)) : 0;
    stones(piece, r.w).forEach((stone, i) => {
      const jolt = broken ? shake(view, piece.id * 31 + i) : 0;
      at(g, r.x + stone.x, r.y + jolt, () => {
        const w = stone.w - 1, h = PLANK - stone.low; // the gap to the next stone is a crack
        px(g, COLOR.orange, 0, 0, w, h);
        ditherRect(g, { x: 0, y: 3, w, h: h - 3 }, COLOR.crimson, 0.6);
        px(g, COLOR.crimson, w - 1, 2, 1, h - 2);
        px(g, COLOR.gold, 0, 0, w, 2);
        px(g, COLOR.night, 1 + Math.floor(noise(piece.id + 9, i) * (w - 2)), 3, 1, 2);
        if (broken > 0.15) px(g, COLOR.night, Math.floor(w / 2), 0, 1, 1 + Math.round(broken * 5));
        if (broken > 0.5) px(g, COLOR.night, Math.floor(w / 2) + 1, 2, 1, 2);
        ditherRect(g, { x: 0, y: 0, w, h }, COLOR.night, broken * 0.45);
      });
    });
  },
};
