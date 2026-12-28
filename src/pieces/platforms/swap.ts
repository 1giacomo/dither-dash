import type { PieceDef } from '../../core/types';
import { TILE } from '../../core/constants';
import { T } from '../../design/theme';
import { box, ownTiles, param } from '../kit';
import { absent } from './breaking';
import { plankRect } from './common';
import { arrow, at, corners, plank, sign, type Edge } from './look';

/** `was`, `vy`: the player's jump and speed a tick ago. `t` = seconds since the last change. */
type State = { there: boolean; was: boolean; vy: number; t: number };

/** Going up this much faster from one tick to the next is a new jump off a wall, not a gust of wind. */
const KICK = 90;

/**
 * Every jump of the player swaps them: the ones that were there vanish and the
 * others appear. Put them in turns, or one of each side by side.
 */
export const swap: PieceDef<State> = {
  type: 'platform.swap', name: 'Jump-swap platform', role: 'support', danger: 0.25,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [{ key: 'first', label: 'There at the start (1 = yes)', min: 0, max: 1, step: 1, default: 1 }],
  reach: ownTiles,
  create: piece => ({ there: param(piece, 'first', 1) > 0, was: false, vy: 0, t: 9 }),
  step: ({ state: s }, dt, world) => {
    const { jumping, vy } = world.player;
    s.t += dt;
    if (jumping && (!s.was || vy < s.vy - KICK)) { s.there = !s.there; s.t = 0; }
    s.was = jumping;
    s.vy = vy;
  },
  colliders: ({ piece, state: s }) => s.there ? [box(plankRect(piece), 'oneway')] : [],
  draw: (g, { piece, state: s }, view) => {
    const r = plankRect(piece), middles = Array.from({ length: piece.cols }, (_, i) => TILE / 2 + i * TILE);
    const body = (dress: { edge?: Edge; wear?: number }) => at(g, r.x, r.y, () => plank(g, r.w, { seed: piece.id, ...dress }));
    if (s.there) {
      body({ edge: s.t < 0.12 && !view.calm ? 'flash' : 'edge' });
      at(g, r.x, r.y, () => { for (const x of middles) sign(g, x, ['up', 'down']); });
      return;
    }
    absent(g, r, s.t, Infinity, piece.id, view, body);
    corners(g, r);
    at(g, r.x, r.y, () => {
      for (const [color, off] of [[T.outline, 1], [T.line, 0]] as const) for (const x of middles) {
        arrow(g, 'up', x - 3 + off, 4 + off, color);
        arrow(g, 'down', x + 3 + off, 4 + off, color);
      }
    });
  },
};
