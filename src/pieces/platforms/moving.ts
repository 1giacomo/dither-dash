import type { Piece, PieceDef, Rect } from '../../core/types';
import { STEP } from '../../core/constants';
import { T } from '../../design/theme';
import { param } from '../kit';
import { PHASE, around, moved, plankRect, shifted, tiles } from './common';
import { at, plank, px, sign, track } from './look';

type State = { t: number };

const upright = (p: Piece) => param(p, 'vertical', 0) > 0;
const distance = (p: Piece) => tiles(p, 'distance', 4);

/** Slows down at both ends, so there is a moment to get on. */
function where(p: Piece, t: number): Rect {
  const round = (Math.PI * distance(p)) / tiles(p, 'speed', 3); // there and back, reaching `speed` in the middle
  const gone = (distance(p) * (1 - Math.cos(2 * Math.PI * (t / round + param(p, 'phase', 0))))) / 2;
  return upright(p) ? shifted(plankRect(p), 0, gone) : shifted(plankRect(p), gone, 0);
}
const farEnd = (p: Piece) => upright(p) ? shifted(plankRect(p), 0, distance(p)) : shifted(plankRect(p), distance(p), 0);

/** Its tiles are the left or upper end of the way. */
export const moving: PieceDef<State> = {
  type: 'platform.moving', name: 'Moving platform', role: 'support', danger: 0.12,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'vertical', label: 'Direction (0 = sideways, 1 = up and down)', min: 0, max: 1, step: 1, default: 0 },
    { key: 'distance', label: 'Distance', min: 1, max: 12, step: 1, default: 4, unit: 'tiles' },
    { key: 'speed', label: 'Top speed', min: 1, max: 7, step: 0.5, default: 3, unit: 'tiles/s' },
    PHASE,
  ],
  reach: p => around(plankRect(p), farEnd(p)),
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => [moved(where(piece, s.t), where(piece, s.t - STEP), 'oneway')],
  draw: (g, { piece, state: s }) => {
    const home = plankRect(piece), end = farEnd(piece), r = where(piece, s.t), mid = r.w / 2;
    track(g, { x: home.x + mid, y: home.y + 3 }, { x: end.x + mid, y: end.y + 3 });
    for (const e of [home, end]) for (const [color, off] of [[T.outline, 1], [T.line, 0]] as const) {
      if (upright(piece)) px(g, color, e.x + mid - 3 + off, e.y + 3 + off, 7, 1);
      else px(g, color, e.x + mid + off, e.y + off, 1, 7);
    }
    at(g, r.x, r.y, () => {
      plank(g, r.w, { seed: piece.id });
      sign(g, mid, upright(piece) ? ['up', 'down'] : ['left', 'right']);
    });
  },
};
