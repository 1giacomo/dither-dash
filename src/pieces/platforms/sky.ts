import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box } from '../kit';
import { arrow, at, px, solid } from './look';

/**
 * What closes the sky. Both hang down from the top edge, wherever they are put,
 * and go on far above the screen: the only way on is below them. The generator
 * uses them now and then, against somebody who keeps flying over everything.
 */

/** px they go on above the screen. Nobody climbs that far. */
const BEYOND = 4096;
/** px of the beam along the lower end, and between two beams of the fence. */
const BEAM = 7, SPAN = 3 * TILE;

/** From the top edge of the screen down to its lower end. */
const hangs = (p: Piece): Rect => { const r = pieceRect(p); return { ...r, y: Math.min(0, r.y), h: Math.max(0, r.y) + r.h }; };
const upwards = (p: Piece): Collider[] => { const r = pieceRect(p); return [box({ ...r, y: r.y - BEYOND, h: r.h + BEYOND }, 'solid')]; };

/** Bars crossing on a dark ground, between posts and beams of whatever the world is made of. */
function grating(g: CanvasRenderingContext2D, r: Rect): void {
  const { w, h } = r;
  at(g, r.x, r.y, () => {
    solid(g, 'grating', h, { w, top: () => 0, bottom: () => h, holds: () => false }, 'one', {}, (x, y, color) => {
      // measured from below, so that the lower end always looks finished
      const up = h - 1 - y;
      if (up === BEAM - 1 || x === 0 || x === w - 4) return T.light;
      if (up === 0 || x === 3 || x === w - 1) return T.dark;
      if (up < BEAM || x < 4 || x >= w - 4) return color;
      const beam = (up - BEAM) % SPAN;
      if (beam >= SPAN - 4) return beam === SPAN - 1 ? T.light : beam === SPAN - 4 ? T.dark : T.mid;
      return (x + y) % 8 === 0 || (x - y + 8 * h) % 8 === 0 ? T.mid : T.deep;
    });
    // through here: one arrow for every four tiles
    const plates = Math.max(1, Math.round(w / (4 * TILE)));
    for (let i = 0; i < plates; i++) {
      const x = Math.round(((i + 0.5) * w) / plates);
      px(g, COLOR.panel, x - 4, h - BEAM, 8, BEAM);
      arrow(g, 'down', x, h - 4, COLOR.gold);
    }
  });
}

const hanging = { role: 'support', danger: 0, sky: true, reach: hangs, create: () => ({}), colliders: rt => upwards(rt.piece), draw: (g, rt) => grating(g, hangs(rt.piece)) } satisfies Partial<PieceDef>;

/** In the way of whoever comes flying. One has to go through below it. */
export const fence: PieceDef = {
  ...hanging, type: 'block.fence', name: 'Fence',
  size: { cols: 1, rows: 6 }, minSize: { cols: 1, rows: 2 }, maxSize: { cols: 2, rows: 14 },
};
/** A lid over a part of the level: nobody leaves the picture there, and every jump ends early. */
export const ceiling: PieceDef = {
  ...hanging, type: 'block.ceiling', name: 'Ceiling',
  size: { cols: 6, rows: 1 }, minSize: { cols: 3, rows: 1 }, maxSize: { cols: 16, rows: 3 },
};
