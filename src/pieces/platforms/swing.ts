import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { PLAYER_W, STEP, TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { param } from '../kit';
import { PHASE, PLANK, moved } from './common';
import { at, chain, hub, plank, px } from './look';

type State = { t: number };

const HUB = 4;
const pivot = (p: Piece): Vec => ({ x: (p.col + p.cols / 2) * TILE, y: p.row * TILE + HUB });
/** From the pivot to where you stand. Hanging still, the plank is in the piece's last row. */
const long = (p: Piece) => Math.max(PLAYER_W, (p.rows - 1) * TILE - HUB);
const widest = (p: Piece) => (param(p, 'angle', 45) * Math.PI) / 180;

function where(p: Piece, t: number): Rect {
  const a = widest(p) * Math.sin(2 * Math.PI * (t / param(p, 'time', 3.2) + param(p, 'phase', 0)));
  const from = pivot(p), w = p.cols * TILE;
  return { x: from.x + Math.sin(a) * long(p) - w / 2, y: from.y + Math.cos(a) * long(p), w, h: PLANK };
}

/** Hangs from two chains and stays level. */
export const swing: PieceDef<State> = {
  type: 'platform.swing', name: 'Swinging platform', role: 'support', danger: 0.2,
  size: { cols: 2, rows: 5 }, minSize: { cols: 1, rows: 3 }, maxSize: { cols: 4, rows: 9 },
  params: [
    { key: 'angle', label: 'Swings out', min: 15, max: 70, step: 5, default: 45, unit: '°' },
    { key: 'time', label: 'There and back takes', min: 2, max: 7, step: 0.2, default: 3.2, unit: 's' },
    PHASE,
  ],
  reach: p => {
    const from = pivot(p), half = Math.sin(widest(p)) * long(p) + (p.cols * TILE) / 2;
    return { x: from.x - half, y: from.y - HUB, w: half * 2, h: HUB + long(p) + PLANK };
  },
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => [moved(where(piece, s.t), where(piece, s.t - STEP), 'oneway')],
  draw: (g, { piece, state: s }) => {
    const from = pivot(piece), r = where(piece, s.t);
    chain(g, from, { x: r.x + 2, y: r.y + 1 });
    chain(g, from, { x: r.x + r.w - 2, y: r.y + 1 });
    hub(g, from.x, from.y);
    at(g, r.x, r.y, () => {
      plank(g, r.w, { seed: piece.id });
      for (const x of [1, r.w - 4]) { px(g, COLOR.panel, x, 2, 3, 3); px(g, COLOR.gold, x + 1, 3); } // the bolts of the chains
    });
  },
};
