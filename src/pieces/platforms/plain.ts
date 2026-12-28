import type { PieceDef } from '../../core/types';
import { TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { box, ownTiles } from '../kit';
import { plankRect } from './common';
import { at, plank, px } from './look';

/** Thin, and you can jump up through it. Every other plank is this one plus a trick. */
export const plain: PieceDef = {
  type: 'platform.plain', name: 'Platform', role: 'support', danger: 0,
  size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 6, rows: 1 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(plankRect(rt.piece), 'oneway')],
  draw: (g, rt) => {
    const r = plankRect(rt.piece);
    at(g, r.x, r.y, () => {
      plank(g, r.w);
      for (let x = TILE; x < r.w; x += TILE) px(g, COLOR.crimson, x, 2, 1, 4); // boards, one per tile
      for (let x = 0; x < r.w; x += TILE) px(g, COLOR.ink, x + 3, 0, 3, 1);
    });
  },
};
