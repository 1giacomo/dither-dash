import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { drawBar } from './bar';
import { PHASE, TURN, WARNING, ease, into, isFree, turnOf } from './common';
import { at, block, blinkOn, corners, hub, px, shake, warning } from './look';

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
    if (!place) {
      drawBar(g, c, long(piece), THICK, (turnOf(piece) * quarters * Math.PI) / 2, () => false); // nothing to stand on while it turns
      hub(g, c.x, c.y);
      return;
    }
    const flat = place.w > place.h, light = warns && blinkOn(view) ? COLOR.ink : COLOR.gold;
    corners(g, flat ? wall(piece) : floor(piece), warns && blinkOn(view) ? COLOR.ink : T.line);
    if (!flat) hub(g, c.x, c.y);
    at(g, place.x + (warns ? shake(view, piece.id) : 0), place.y, () => {
      // full of holes until you step out of the way
      block(g, place.w, place.h, 'courses', { seed: piece.id, edge: !s.solid ? 'ghost' : warns ? warning(view) : 'edge', wear: s.solid ? 0 : 0.6 });
      // studs along the middle: heavier than a plank
      for (let o = 8; o < long(piece); o += 8) if (o !== long(piece) / 2) px(g, COLOR.panel, flat ? o - 1 : 3, flat ? 4 : o - 1, 2, 2);
      const x = place.w / 2, y = place.h / 2;
      px(g, COLOR.panel, x - 3, flat ? 2 : y - 3, 6, flat ? 5 : 6);
      px(g, light, x - 1, y - (flat ? 0 : 1), 2, 2);
    });
  },
};
