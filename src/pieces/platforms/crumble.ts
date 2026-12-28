import type { Piece, PieceDef } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { box, ownTiles, param } from '../kit';
import { absent, cracks, dissolves, strain } from './breaking';
import { PLANK, plankRect } from './common';
import { at, plank, plankPart, px, shake } from './look';

const WHOLE = 0, CRACKING = 1, GONE = 2;
/** `t` = seconds in this phase. */
type State = { phase: number; t: number };

const holdsFor = (p: Piece) => param(p, 'delay', 0.6);
const awayFor = (p: Piece) => param(p, 'back', 3);

/** Loose parts, 5 to 9 px wide. Every piece breaks in its own places. */
function parts(p: Piece, width: number): { x: number; w: number }[] {
  const out = [];
  for (let x = 0, i = 0; x < width; i++) {
    let w = 5 + Math.floor(noise(p.id, i) * 5);
    if (width - x - w < 5) w = width - x;
    out.push({ x, w });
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
    const r = plankRect(piece), seed = piece.id;
    if (s.phase === GONE) {
      absent(g, r, s.t, awayFor(piece) - s.t, seed, view, dress => at(g, r.x, r.y, () => plank(g, r.w, { seed, ...dress })));
      return;
    }
    const broken = s.phase === CRACKING ? Math.min(1, s.t / holdsFor(piece)) : 0;
    // a cloud gets thinner, everything else cracks
    const wear = dissolves() ? 0.12 + broken * 0.55 : broken * 0.2;
    strain(g, r, broken, seed, view);
    px(g, T.outline, r.x, r.y, r.w, PLANK - 1); // the dark between the parts
    parts(piece, r.w).forEach((part, i) => {
      const jolt = broken ? shake(view, seed * 31 + i) : 0, last = part.x + part.w === r.w;
      const wide = part.w - (last ? 0 : 1);
      plankPart(g, r.w, { seed, wear }, part.x, wide, r.x + part.x, r.y + jolt);
      at(g, r.x + part.x, r.y + jolt, () => cracks(g, wide, PLANK, broken, seed + i, 9));
    });
  },
};
