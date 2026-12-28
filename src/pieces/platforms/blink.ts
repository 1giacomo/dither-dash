import type { Piece, PieceDef } from '../../core/types';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { PHASE, PLANK, WARNING, into, plankRect } from './common';
import { at, blinkOn, plank, px, track } from './look';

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
    at(g, r.x, r.y, () => {
      if (left > 0) {
        const warns = left < WARNING;
        plank(g, r.w, warns && blinkOn(view) ? COLOR.ink : COLOR.gold);
        for (let x = 4; x < r.w - 3; x += 4) px(g, COLOR.night, x, 0, 1, PLANK); // a row of lamps
        // it runs out from the middle to the ends, so the time left can be read
        if (warns) {
          const gone = Math.round((1 - left / WARNING) * (r.w / 2 - 4));
          ditherRect(g, { x: r.w / 2 - gone, y: 0, w: gone * 2, h: PLANK }, COLOR.night, blinkOn(view) ? 0.75 : 0.5);
        }
      } else {
        track(g, { x: 5, y: 1 }, { x: r.w - 6, y: 1 });
        if (until < WARNING) {
          const grown = Math.round((1 - until / WARNING) * (r.w / 2 - 3));
          for (const x of [3, r.w - 3 - grown]) ditherRect(g, { x, y: 1, w: grown, h: PLANK - 2 }, COLOR.orange, 0.5);
        }
      }
      // the two holders never leave
      for (const x of [0, r.w - 3]) {
        px(g, COLOR.dim, x, 0, 3, PLANK);
        px(g, left > 0 ? COLOR.gold : COLOR.panel, x + 1, 1, 1, PLANK - 2);
      }
    });
  },
};
