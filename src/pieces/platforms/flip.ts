import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { TILE } from '../../core/constants';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { box, param } from '../kit';
import { barBoxes, drawBar } from './bar';
import { PHASE, TURN, WARNING, ease, into, isFree, turnOf } from './common';
import { at, block, blinkOn, corners, hub, px, shake } from './look';

/** `solid` turns true after a turn, as soon as the player is out of the way. */
type State = { t: number; solid: boolean };

const THICK = 8, TURNING = 0.3;
const long = (p: Piece) => p.cols * TILE;
const middle = (p: Piece): Vec => ({ x: (p.col + p.cols / 2) * TILE, y: p.row * TILE + THICK / 2 });

const floor = (p: Piece): Rect => ({ x: p.col * TILE, y: p.row * TILE, w: long(p), h: THICK });
function wall(p: Piece): Rect {
  const c = middle(p);
  return { x: c.x - THICK / 2, y: c.y - long(p) / 2, w: THICK, h: long(p) };
}

/** A round is: floor, turn, wall, turn. */
function clock(p: Piece, t: number): { quarters: number; left: number; place: Rect | null } {
  const every = param(p, 'every', 2.5), now = into(t + param(p, 'phase', 0) * every * 2, every * 2);
  const second = now >= every, left = every - TURNING - (second ? now - every : now);
  return {
    quarters: (second ? 1 : 0) + ease(-left / TURNING), left,
    place: left <= 0 ? null : second ? wall(p) : floor(p),
  };
}

/** A gate and a trapdoor in one: a floor for a while, then a wall. Solid both ways. */
export const flip: PieceDef<State> = {
  type: 'platform.flip', name: 'Flip door', role: 'support', danger: 0.28,
  size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'every', label: 'Turns every', min: 1.6, max: 6, step: 0.2, default: 2.6, unit: 's' },
    TURN, PHASE,
  ],
  reach: p => {
    const f = floor(p), w = wall(p);
    return { x: f.x, y: w.y, w: f.w, h: w.h };
  },
  create: piece => ({ t: 0, solid: clock(piece, 0).place !== null }),
  step: ({ piece, state: s }, dt, world) => {
    s.t += dt;
    const { place } = clock(piece, s.t);
    s.solid = place !== null && (s.solid || isFree(place, world));
  },
  colliders: ({ piece, state: s }) => {
    const { place } = clock(piece, s.t);
    return place && s.solid ? [box(place, 'solid')] : [];
  },
  draw: (g, { piece, state: s }, view) => {
    const c = middle(piece), { quarters, left, place } = clock(piece, s.t), warns = left > 0 && left < WARNING;
    if (place) {
      const next = place.w > place.h ? wall(piece) : floor(piece);
      corners(g, next, warns && blinkOn(view) ? COLOR.ink : COLOR.dim);
      at(g, place.x + (warns ? shake(view, piece.id) : 0), place.y, () => {
        block(g, place.w, place.h);
        // studs along the middle: heavier than a plank
        for (let o = 8; o < long(piece); o += 8) px(g, COLOR.night, place.w > place.h ? o - 1 : 3, place.w > place.h ? 4 : o - 1, 2, 2);
        if (warns && blinkOn(view)) px(g, COLOR.ink, 0, 0, place.w, 2);
        if (!s.solid) ditherRect(g, { x: 0, y: 0, w: place.w, h: place.h }, COLOR.night, 0.6); // waits for you to step out
      });
    } else {
      const angle = (turnOf(piece) * quarters * Math.PI) / 2;
      drawBar(g, barBoxes(c.x, c.y, long(piece), THICK, angle), () => false); // nothing to stand on while it turns
    }
    hub(g, c.x, c.y, warns && blinkOn(view) ? COLOR.ink : COLOR.gold);
    if (place === null || place.w < place.h) return;
    px(g, warns && blinkOn(view) ? COLOR.ink : COLOR.gold, c.x - 4, place.y, 8, 2); // the edge runs on across the hub
  },
};
