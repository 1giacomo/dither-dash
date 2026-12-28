import type { Piece, PieceDef } from '../../core/types';
import { STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { TUNING } from '../../motion/tuning';
import { box, ownTiles, param } from '../kit';
import { drawCase, drawEdge, loop, rim } from './parts';

const amount = (p: Piece): number => param(p, 'glue', 0.6);

/** Honey: no sliding, slow steps and heavy feet, so jumps come out short and low. */
export const sticky: PieceDef = {
  type: 'gadget.sticky', name: 'Honey', role: 'gadget', danger: 0.15,
  size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 8, rows: 1 },
  params: [{ key: 'glue', label: 'Stickiness', min: 0.2, max: 1, step: 0.1, default: 0.6 }],
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid', { grip: 1 + amount(rt.piece) })],
  // Grip alone only makes the player stop faster. The drag makes them slow, and
  // the pull down takes speed off in the one tick in which they jump.
  force: (rt, player) => player.grounded && player.groundPiece === rt.piece.id
    ? { x: -player.vx * 50 * amount(rt.piece), y: (0.4 * amount(rt.piece) * TUNING.jump) / STEP }
    : null,

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), time = view.calm ? 0 : view.time;
    drawCase(g, r);
    // honey runs down the front in drops of different length, and slowly keeps running
    for (let x = 0; x < r.w; x += 4) {
      const id = rt.piece.id * 31 + x, long = 3 + noise(id) * 6;
      const drop = Math.round(long + Math.sin(time * (0.5 + noise(id, 1)) + noise(id, 2) * 6) * 1.5);
      g.fillStyle = COLOR.orange;
      g.fillRect(r.x + x, r.y, 4, drop + 1);
      g.fillStyle = COLOR.gold;
      g.fillRect(r.x + x, r.y, 4, drop - 1);
      g.fillRect(r.x + x + 1, r.y, 2, drop);
      if (drop > 6) { g.fillStyle = COLOR.ink; g.fillRect(r.x + x + 1, r.y + drop - 4, 1, 2); }
      // now and then a drop comes loose
      const fall = loop(time * 0.22 + noise(id, 3));
      if (noise(id, 4) < 0.4 && fall > 0.75) {
        const y = r.y + drop + 1 + Math.floor((fall - 0.75) * 4 * (r.h - drop - 4));
        g.fillStyle = COLOR.gold;
        g.fillRect(r.x + x + 1, y, 2, 2);
      }
    }
    g.fillStyle = COLOR.gold;
    g.fillRect(r.x, r.y, r.w, 4);
    g.fillStyle = COLOR.ink;
    for (let x = 3; x < r.w - 3; x += 11) g.fillRect(r.x + x, r.y + 3, 3, 1);
    drawEdge(g, r);
    g.fillStyle = rim();
    g.fillRect(r.x, r.y + 2, 1, r.h - 2);
    g.fillRect(r.x + r.w - 1, r.y + 2, 1, r.h - 2);
  },
};
