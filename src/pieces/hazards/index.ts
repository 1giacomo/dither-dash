import type { PieceDef } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { COLOR } from '../../design/palette';
import { box, ownTiles } from '../kit';

/** rot 0 points up from the floor, 1 right, 2 down from a ceiling, 3 left. */
const spikes: PieceDef = {
  type: 'hazard.spikes', name: 'Spikes', role: 'hazard', danger: 0.3,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  rotations: [0, 1, 2, 3], needsSurface: true,
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => {
    const r = pieceRect(rt.piece), t = 7, m = 3; // forgiving: smaller than it looks
    const at = [
      { x: r.x + m, y: r.y + r.h - t, w: r.w - 2 * m, h: t },
      { x: r.x, y: r.y + m, w: t, h: r.h - 2 * m },
      { x: r.x + m, y: r.y, w: r.w - 2 * m, h: t },
      { x: r.x + r.w - t, y: r.y + m, w: t, h: r.h - 2 * m },
    ][rt.piece.rot]!;
    return [box(at, 'hazard')];
  },
  draw: (g, rt) => {
    const r = pieceRect(rt.piece);
    g.translate(r.x + r.w / 2, r.y + r.h / 2);
    g.rotate((rt.piece.rot * Math.PI) / 2);
    const long = rt.piece.rot % 2 ? r.h : r.w, half = (rt.piece.rot % 2 ? r.w : r.h) / 2;
    for (let x = -long / 2; x < long / 2; x += TILE / 2) for (let i = 0; i < 5; i++) {
      g.fillStyle = i === 4 ? COLOR.ink : i > 1 ? COLOR.red : COLOR.crimson;
      const wide = 8 - i * 2 || 1;
      g.fillRect(x + 4 - wide / 2, half - (i + 1) * 2, wide, 2);
    }
  },
};

export const HAZARDS: PieceDef<any>[] = [spikes];
