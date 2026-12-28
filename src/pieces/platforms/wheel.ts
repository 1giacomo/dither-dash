import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { COLOR } from '../../design/palette';
import { ownTiles, param } from '../kit';
import { PHASE, PLANK, TURN, moved, turnOf } from './common';
import { at, hub, plank, px, wire } from './look';

type State = { t: number };

const SEAT = 24; // px wide: room for one player and a small step
const count = (p: Piece) => Math.max(2, Math.min(4, Math.round(param(p, 'count', 3))));
const middle = (p: Piece): Vec => { const r = pieceRect(p); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

function seat(p: Piece, t: number, i: number): Rect {
  const r = pieceRect(p), c = middle(p);
  const turns = (turnOf(p) * param(p, 'speed', 50) * t) / 360 + param(p, 'phase', 0) + i / count(p);
  const a = turns * 2 * Math.PI;
  return {
    x: c.x + (Math.cos(a) * (r.w - SEAT)) / 2 - SEAT / 2,
    y: c.y + (Math.sin(a) * (r.h - PLANK)) / 2 - PLANK / 2, w: SEAT, h: PLANK,
  };
}
const seats = (p: Piece, t: number) => Array.from({ length: count(p) }, (_, i) => seat(p, t, i));

/** A ferris wheel. The seats use the whole of the piece's tiles: a bigger piece is a bigger wheel. */
export const wheel: PieceDef<State> = {
  type: 'platform.wheel', name: 'Rotating platforms', role: 'support', danger: 0.22,
  size: { cols: 6, rows: 5 }, minSize: { cols: 5, rows: 4 }, maxSize: { cols: 10, rows: 9 },
  params: [
    { key: 'count', label: 'Platforms', min: 2, max: 4, step: 1, default: 3 },
    { key: 'speed', label: 'Speed', min: 20, max: 110, step: 5, default: 50, unit: '°/s' },
    TURN, PHASE,
  ],
  reach: ownTiles,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) =>
    seats(piece, s.t).map((r, i) => moved(r, seat(piece, s.t - STEP, i), 'oneway', i)),
  draw: (g, { piece, state: s }) => {
    const c = middle(piece), r = pieceRect(piece), all = seats(piece, s.t);
    // the circle they follow
    const dots = Math.round((r.w + r.h) / 4);
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * 2 * Math.PI;
      px(g, COLOR.dim, c.x + (Math.cos(a) * (r.w - SEAT)) / 2, c.y + (Math.sin(a) * (r.h - PLANK)) / 2);
    }
    for (const b of all) {
      const end = { x: b.x + SEAT / 2, y: b.y + PLANK / 2 };
      wire(g, { x: c.x + 1, y: c.y + 1 }, { x: end.x + 1, y: end.y + 1 }, COLOR.line);
      wire(g, c, end, COLOR.crimson);
    }
    hub(g, c.x, c.y);
    for (const b of all) at(g, b.x, b.y, () => {
      plank(g, SEAT);
      px(g, COLOR.panel, SEAT / 2 - 2, 2, 4, 3); // the pin it hangs on, which keeps it level
      px(g, COLOR.gold, SEAT / 2 - 1, 3, 2, 1);
    });
  },
};
