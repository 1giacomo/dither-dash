import type { Collider, Piece, PieceDef, Vec } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { param } from '../kit';
import { barBoxes, barSpots, drawBar, holding } from './bar';
import { PHASE, PLANK, TURN, WARNING, ease, into, turnOf } from './common';
import { arrow, blinkOn, hub, px } from './look';

type State = { t: number };

const long = (p: Piece) => p.cols * TILE;
const middle = (p: Piece): Vec => ({ x: (p.col + p.cols / 2) * TILE, y: p.row * TILE + PLANK / 2 });
const rest = (p: Piece) => param(p, 'rest', 1.2);
const halfTurn = (p: Piece) => param(p, 'time', 2.8);

/** Rests level, does half a turn, rests again. */
function clock(p: Piece, t: number): { angle: number; untilTurn: number } {
  const round = rest(p) + halfTurn(p), at = t + param(p, 'phase', 0) * round, now = into(at, round);
  const halves = into(Math.floor(at / round), 2) + ease((now - rest(p)) / halfTurn(p));
  return { angle: turnOf(p) * Math.PI * halves, untilTurn: rest(p) - now };
}

/** Too steep to stand on past 40°. Only the tip carries you all the way over the top. */
export const spinner: PieceDef<State> = {
  type: 'platform.spinner', name: 'Turning bar', role: 'support', danger: 0.3,
  size: { cols: 5, rows: 1 }, minSize: { cols: 3, rows: 1 }, maxSize: { cols: 7, rows: 1 },
  params: [
    { key: 'rest', label: 'Rests for', min: 0.8, max: 4, step: 0.2, default: 1.2, unit: 's' },
    { key: 'time', label: 'Half a turn takes', min: 2, max: 7, step: 0.2, default: 2.8, unit: 's' },
    TURN, PHASE,
  ],
  reach: p => {
    const c = middle(p), half = long(p) / 2;
    return { x: c.x - half, y: c.y - half, w: half * 2, h: half * 2 };
  },
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    // the solver asks for this all the time, so the angle is worked out once for all boxes
    const c = middle(piece), { angle } = clock(piece, s.t), before = clock(piece, s.t - STEP).angle;
    const cos = Math.cos(angle), sin = Math.sin(angle), spots = barSpots(long(piece), PLANK);
    const dx = (cos - Math.cos(before)) / STEP, dy = (sin - Math.sin(before)) / STEP;
    const holds = holding(spots.length, angle), out: Collider[] = [];
    spots.forEach((far, part) => {
      if (!holds(part)) return;
      out.push({
        x: c.x + far * cos - PLANK / 2, y: c.y + far * sin - PLANK / 2, w: PLANK, h: PLANK,
        kind: 'oneway', part, vx: far * dx, vy: far * dy,
      });
    });
    return out;
  },
  draw: (g, { piece, state: s }, view) => {
    const c = middle(piece), { angle, untilTurn } = clock(piece, s.t), half = long(piece) / 2;
    // the circle its tips draw
    const dots = Math.round(half / 1.6);
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * 2 * Math.PI;
      px(g, COLOR.dim, c.x + Math.cos(a) * (half - 1), c.y + Math.sin(a) * (half - 1));
    }
    const bar = barBoxes(c.x, c.y, long(piece), PLANK, angle);
    drawBar(g, bar, holding(bar.length, angle));
    const warns = untilTurn > 0 && untilTurn < WARNING;
    hub(g, c.x, c.y + 1, warns && blinkOn(view) ? COLOR.ink : warns ? COLOR.crimson : COLOR.gold);
    if (untilTurn > 0) px(g, COLOR.gold, c.x - 4, c.y - 3, 8, 2);
    // a mark on each arm shows which way it goes
    if (untilTurn > 0) for (const side of [-1, 1]) {
      arrow(g, side === turnOf(piece) ? 'down' : 'up', c.x + side * (half - 9), c.y + 1, warns && blinkOn(view) ? COLOR.ink : COLOR.night);
    }
  },
};
