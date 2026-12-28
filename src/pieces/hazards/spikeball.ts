import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { PieceDef } from '../../core/types';
import { COLOR } from '../../design/palette';
import { ownTiles } from '../kit';
import { disc, dot, hot, middle, mix, sprite, stamp } from './parts';

const SPIKES = 8;

/** Eight long spikes around a round, lit body. */
const picture = () => sprite('spikeball', TILE, TILE, (x, y) => {
  const R = TILE / 2, dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy);
  const body = R * 0.6;
  if (r < body) {
    // lit from the top left
    return mix([COLOR.night, COLOR.crimson, COLOR.red], 1.2 - (dx + dy) / body, x, y);
  }
  const turn = (Math.atan2(dy, dx) / (2 * Math.PI)) * SPIKES;
  const beside = Math.abs(turn - Math.round(turn)) * ((2 * Math.PI) / SPIKES) * r;
  if (beside > Math.max(0.75, (R + 1 - r) * 0.5)) return null;
  return r > R - 1.6 ? COLOR.ink : COLOR.red;
});

export const spikeball: PieceDef = {
  type: 'hazard.spikeball', name: 'Spiked ball', role: 'hazard', danger: 0.3,
  size: { cols: 1, rows: 1 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [disc(middle(pieceRect(rt.piece)), 12)],
  draw: (g, rt, view) => {
    const at = middle(pieceRect(rt.piece));
    stamp(g, picture(), at);
    dot(g, at.x - 2, at.y - 2, 2, hot(view, rt.piece.id));
  },
};
