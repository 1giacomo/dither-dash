import type { Piece, PieceDef } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { box, param } from '../kit';
import { around, plankRect, shifted, tiles } from './common';
import { arrow, at, blinkOn, corners, plank, px, shake, track } from './look';

const WAITING = 0, SHAKING = 1, DROPPING = 2, DOWN = 3, RISING = 4;
/** `t` = seconds in this phase, `low` = px below home, `was` = the same a tick ago. */
type State = { phase: number; t: number; low: number; was: number; speed: number };

const TOP_SPEED = 16 * TILE, WAY_BACK = 3 * TILE;
const drop = (p: Piece) => tiles(p, 'drop', 5);

export const falling: PieceDef<State> = {
  type: 'platform.falling', name: 'Falling platform', role: 'support', danger: 0.2,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'delay', label: 'Holds for', min: 0.4, max: 1.6, step: 0.1, default: 0.5, unit: 's' },
    { key: 'drop', label: 'Falls', min: 2, max: 12, step: 1, default: 5, unit: 'tiles' },
    { key: 'pull', label: 'Gains speed', min: 10, max: 50, step: 5, default: 25, unit: 'tiles/s²' },
    { key: 'back', label: 'Waits below for', min: 0.5, max: 5, step: 0.5, default: 1, unit: 's' },
  ],
  reach: p => around(plankRect(p), shifted(plankRect(p), 0, drop(p))),
  create: () => ({ phase: WAITING, t: 0, low: 0, was: 0, speed: 0 }),
  step: ({ piece, state: s }, dt) => {
    const next = (phase: number) => { s.phase = phase; s.t = 0; s.speed = 0; };
    s.was = s.low;
    s.t += dt;
    if (s.phase === SHAKING && s.t >= param(piece, 'delay', 0.5)) next(DROPPING);
    else if (s.phase === DROPPING) {
      s.speed = Math.min(TOP_SPEED, s.speed + tiles(piece, 'pull', 25) * dt);
      s.low = Math.min(drop(piece), s.low + s.speed * dt);
      if (s.low === drop(piece)) next(DOWN);
    } else if (s.phase === DOWN && s.t >= param(piece, 'back', 1)) next(RISING);
    else if (s.phase === RISING) {
      s.low = Math.max(0, s.low - WAY_BACK * dt);
      if (s.low === 0) next(WAITING);
    }
  },
  colliders: ({ piece, state: s }) =>
    [box(shifted(plankRect(piece), 0, s.low), 'oneway', { vy: (s.low - s.was) / STEP })],
  onContact: ({ state: s }, contact) => {
    if (s.phase === WAITING && contact.side === 'bottom') { s.phase = SHAKING; s.t = 0; }
  },
  draw: (g, { piece, state: s }, view) => {
    const r = plankRect(piece), end = r.y + drop(piece);
    // two guide lines, and a stop at the bottom: this is how far it goes
    for (const x of [r.x + 1, r.x + r.w - 2]) {
      track(g, { x, y: r.y + 3 }, { x, y: end + 3 });
      px(g, COLOR.dim, x - 1, end + 6, 3, 1);
    }
    if (s.low > 8) corners(g, r, COLOR.dim);
    const warns = s.phase === SHAKING;
    at(g, r.x + (warns ? shake(view, piece.id) : 0), r.y + s.low, () => {
      plank(g, r.w, warns && blinkOn(view) ? COLOR.ink : COLOR.gold);
      for (let x = 8; x < r.w; x += TILE / 2) if (x % TILE) arrow(g, 'down', x, 4, warns || s.phase === DROPPING ? COLOR.ink : COLOR.night);
      px(g, COLOR.dim, 0, 1, 3, 4); // the shoes that run along the guides
      px(g, COLOR.dim, r.w - 3, 1, 3, 4);
      px(g, COLOR.gold, 0, 0, r.w, 1);
    });
  },
};
