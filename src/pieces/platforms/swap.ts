import type { PieceDef } from '../../core/types';
import { TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { PLANK, plankRect } from './common';
import { arrow, at, corners, plank, px, track } from './look';

/** `was`: the player was already rising from a jump a tick ago. `t` = seconds since the last change. */
type State = { there: boolean; was: boolean; t: number };

/**
 * Every jump of the player swaps them: the ones that were there vanish and the
 * others appear. Put them in turns, or one of each side by side.
 */
export const swap: PieceDef<State> = {
  type: 'platform.swap', name: 'Jump-swap platform', role: 'support', danger: 0.25,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [{ key: 'first', label: 'There at the start (1 = yes)', min: 0, max: 1, step: 1, default: 1 }],
  reach: ownTiles,
  create: piece => ({ there: param(piece, 'first', 1) > 0, was: false, t: 9 }),
  step: ({ state: s }, dt, world) => {
    const jumping = world.player.jumping;
    s.t += dt;
    if (jumping && !s.was) { s.there = !s.there; s.t = 0; }
    s.was = jumping;
  },
  colliders: ({ piece, state: s }) => s.there ? [box(plankRect(piece), 'oneway')] : [],
  draw: (g, { piece, state: s }, view) => {
    const r = plankRect(piece), fresh = s.t < 0.12 && !view.calm;
    at(g, r.x, r.y, () => {
      if (s.there) {
        plank(g, r.w, fresh ? COLOR.ink : COLOR.gold);
        for (let x = TILE / 2; x < r.w; x += TILE) {
          px(g, COLOR.night, x - 5, 2, 10, PLANK - 2);
          arrow(g, 'up', x - 2, 4, COLOR.gold);
          arrow(g, 'down', x + 2, 4, COLOR.gold);
        }
        return;
      }
      if (fresh) track(g, { x: 0, y: 2 }, { x: r.w - 1, y: 2 }, COLOR.ink, 2);
      corners(g, { x: 0, y: 0, w: r.w, h: PLANK }, COLOR.dim);
      for (let x = TILE / 2; x < r.w; x += TILE) { arrow(g, 'up', x - 2, 3, COLOR.dim); arrow(g, 'down', x + 2, 3, COLOR.dim); }
    });
  },
};
