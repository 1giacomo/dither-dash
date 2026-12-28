import type { PieceDef } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { WARNING, isFree } from './common';
import { at, blinkOn, block, debris, px, shake, trace } from './look';

const WHOLE = 0, BREAKING = 1, GONE = 2;
/**
 * `hits` = landings so far, `t` = seconds in this phase. `on` and `was`: stood on in
 * this tick and the one before. `air`: the player was in the air when the tick began.
 */
type State = { phase: number; t: number; hits: number; on: boolean; was: boolean; air: boolean };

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
    const r = pieceRect(piece), back = param(piece, 'back', 5);
    if (s.phase === GONE) {
      if (back > 0) trace(g, r, 1 - (back - s.t) / WARNING);
      if (s.t < 0.7) debris(g, r, s.t, piece.id, view);
      return;
    }
    const breaking = s.phase === BREAKING;
    at(g, r.x + (breaking ? shake(view, piece.id) : 0), r.y, () => {
      block(g, r.w, r.h);
      // a frame and a cross: the only wooden thing around
      for (let y = 5; y < r.h - 3; y += 4) px(g, COLOR.crimson, 3, y, r.w - 6);
      const inner = r.h - 7;
      for (let y = 0; y < inner; y++) {
        const x = 3 + Math.round((y / (inner - 1)) * (r.w - 8));
        for (const at of [x, r.w - 2 - x]) { px(g, COLOR.night, at - 1, y + 4, 4); px(g, COLOR.gold, at, y + 4, 2); }
      }
      px(g, COLOR.night, 2, 3, r.w - 4);
      px(g, COLOR.night, 2, r.h - 3, r.w - 4);
      px(g, COLOR.night, 2, 3, 1, r.h - 5);
      px(g, COLOR.night, r.w - 3, 3, 1, r.h - 5);
      if (breaking && blinkOn(view)) px(g, COLOR.ink, 0, 0, r.w, 2);
      // one more crack for every landing
      for (let i = 0; i < s.hits * 2 * piece.cols; i++) {
        let x = 2 + noise(piece.id, i) * (r.w - 4);
        const long = (0.35 + 0.65 * noise(i, piece.id)) * r.h * (breaking ? 1 : 0.7);
        for (let y = 0; y < long; y++) {
          px(g, COLOR.night, x, y, breaking ? 2 : 1);
          x = Math.max(1, Math.min(r.w - 3, x + Math.round((noise(i + 7, y) - 0.5) * 2.4)));
        }
      }
      if (breaking) ditherRect(g, { x: 0, y: 0, w: r.w, h: r.h }, COLOR.night, 0.15 + 0.35 * (s.t / WARNING));
    });
  },
};
