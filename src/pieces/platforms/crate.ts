import type { PieceDef } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { T } from '../../design/theme';
import { box, ownTiles, param } from '../kit';
import { absent, cracks, dissolves, strain } from './breaking';
import { WARNING, isFree } from './common';
import { at, boxShape, shake, solid, warning, type Edge } from './look';
import { look } from './material';

const WHOLE = 0, BREAKING = 1, GONE = 2;
/**
 * `hits` = landings so far, `t` = seconds in this phase. `on` and `was`: stood on in
 * this tick and the one before. `air`: the player was in the air when the tick began.
 */
type State = { phase: number; t: number; hits: number; on: boolean; was: boolean; air: boolean };

const darker = (color: string): string => color === T.light ? T.mid : color === T.mid ? T.dark : T.deep;

/** A cross in a frame, filled with whatever the world is made of. Soft things only get the cross. */
const frame = (w: number, h: number) => (x: number, y: number, color: string): string => {
  const { soft } = look(), side = Math.min(x, w - 1 - x, h - 1 - y, y - 2);
  // how far from the two diagonals of what is inside the frame
  const across = ((x - 4.5) / (w - 10)) * (h - 12) + 6.5;
  const off = Math.min(Math.abs(y - across), Math.abs(y - (h + 1 - across)));
  if (soft) return side < 3 || off >= 2.2 ? color : off < 1.1 ? T.deep : T.light;
  if (side < 2) return side === 0 && (y === h - 1 || x === w - 1) ? T.mid : T.light;
  if (side === 2) return T.deep;
  return off < 1.1 ? T.light : off < 2.2 ? T.deep : darker(color);
};

/** Walking over it does nothing. Landing on it does. */
export const crate: PieceDef<State> = {
  type: 'block.crate', name: 'Crate', role: 'support', danger: 0.1,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 3, rows: 3 },
  params: [
    { key: 'hits', label: 'Breaks after', min: 1, max: 4, step: 1, default: 2, unit: 'landings' },
    { key: 'back', label: 'Comes back after (0 = never)', min: 0, max: 10, step: 1, default: 5, unit: 's' },
  ],
  reach: ownTiles,
  create: () => ({ phase: WHOLE, t: 0, hits: 0, on: false, was: false, air: false }),
  step: ({ piece, state: s }, dt, world) => {
    s.was = s.on;
    s.on = false;
    s.air = !world.player.grounded;
    s.t += dt;
    if (s.phase === BREAKING && s.t >= WARNING) { s.phase = GONE; s.t = 0; }
    const back = param(piece, 'back', 5);
    if (s.phase === GONE && back > 0 && s.t >= back && isFree(pieceRect(piece), world)) {
      s.phase = WHOLE;
      s.t = s.hits = 0;
    }
  },
  colliders: rt => rt.state.phase === GONE ? [] : [box(pieceRect(rt.piece), 'solid')],
  onContact: ({ piece, state: s }, contact) => {
    if (contact.side !== 'bottom') return;
    if (s.phase === WHOLE && s.air && !s.was && !s.on && ++s.hits >= param(piece, 'hits', 2)) { s.phase = BREAKING; s.t = 0; }
    s.on = true;
  },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), seed = piece.id, back = param(piece, 'back', 5);
    const body = (dress: { edge?: Edge; wear?: number }) => at(g, r.x, r.y, () =>
      solid(g, 'crate', r.h, boxShape(r.w, r.h), 'courses', { seed, ...dress }, frame(r.w, r.h)));
    if (s.phase === GONE) {
      absent(g, r, s.t, back > 0 ? back - s.t : Infinity, seed, view, body);
      return;
    }
    const breaking = s.phase === BREAKING, broken = breaking ? s.t / WARNING : 0, hurt = s.hits / param(piece, 'hits', 2);
    if (breaking) strain(g, r, broken, seed, view);
    at(g, breaking ? shake(view, seed) : 0, 0, () => {
      body({ edge: breaking ? warning(view) : 'edge', wear: dissolves() ? hurt * 0.35 + broken * 0.3 : broken * 0.35 });
      // more cracks after every landing
      if (s.hits) at(g, r.x, r.y, () => cracks(g, r.w, r.h, breaking ? 1 : 0.35 + hurt * 0.4, seed, 6));
    });
  },
};
