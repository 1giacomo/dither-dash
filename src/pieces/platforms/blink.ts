import type { Piece, PieceDef } from '../../core/types';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, ownTiles, param } from '../kit';
import { absent } from './breaking';
import { PHASE, PLANK, WARNING, into, plankRect } from './common';
import { at, dot, plank, px, warning, type Edge } from './look';

type State = { t: number };

const there = (p: Piece) => param(p, 'on', 1.8);
const rhythm = (p: Piece) => there(p) + param(p, 'off', 1.4);
/** Seconds into the current round: first it is there, then it isn't. */
const now = (p: Piece, t: number) => into(t + param(p, 'phase', 0) * rhythm(p), rhythm(p));

/** Give two of them the same times and half a rhythm of difference, and they take turns. */
export const blink: PieceDef<State> = {
  type: 'platform.blink', name: 'Blinking platform', role: 'support', danger: 0.25,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'on', label: 'There for', min: 1, max: 5, step: 0.2, default: 1.8, unit: 's' },
    { key: 'off', label: 'Gone for', min: 0.6, max: 5, step: 0.2, default: 1.4, unit: 's' },
    PHASE,
  ],
  reach: ownTiles,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => now(piece, s.t) < there(piece) ? [box(plankRect(piece), 'oneway')] : [],
  draw: (g, { piece, state: s }, view) => {
    const r = plankRect(piece), t = now(piece, s.t), left = there(piece) - t, until = rhythm(piece) - t;
    const here = left > 0, warns = here && left < WARNING, body = (dress: { edge: Edge; wear?: number }) =>
      at(g, r.x, r.y, () => plank(g, r.w, { seed: piece.id, ...dress }));
    if (here) body({ edge: warns ? warning(view) : 'edge', wear: warns ? 0.45 * (1 - left / WARNING) : 0 });
    else absent(g, r, t - there(piece), until, piece.id, view, body);
    at(g, r.x, r.y, () => {
      // a row of lamps counts down the time it stays, and up again while it is gone
      const lamps = Math.floor((r.w - 6) / 4), start = Math.round((r.w - lamps * 4 + 1) / 2);
      const lit = Math.ceil(lamps * (here ? left / there(piece) : 1 - until / param(piece, 'off', 1.4)));
      if (here) px(g, COLOR.panel, start - 1, 3, lamps * 4 + 1, 3);
      for (let i = 0; i < lamps; i++) {
        const on = i < lit;
        if (here) px(g, on ? (warns ? COLOR.ink : COLOR.gold) : COLOR.line, start + i * 4, 4, 3);
        else if (on) dot(g, start + 1 + i * 4, 4);
      }
      // the two holders never leave
      for (const x of [0, r.w - 2]) {
        px(g, T.outline, x - 1, 1, 4, PLANK + 1);
        px(g, T.line, x, 2, 2, PLANK - 2);
        px(g, here ? COLOR.gold : COLOR.panel, x, 3, 2, 2);
      }
    });
  },
};
