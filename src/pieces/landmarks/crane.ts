import type { Piece, PieceDef, Rect } from '../../core/types';
import { STEP } from '../../core/constants';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, ease, into, PHASE, plankRect, shifted, tiles } from '../platforms/common';
import { at, chain, hub, plank, px } from '../platforms/look';
import { ride, slices, type G } from './parts';

type State = { t: number };

const PAUSE = 0.25;       // s, where it changes from hoisting to driving
const HOOK = 26;          // px from the hook down to the beam: room for somebody to stand
const TOP = HOOK + 30;    // px from the rail down to the beam at its highest

function plan(p: Piece) {
  const lift = tiles(p, 'lift', 5), across = tiles(p, 'across', -4), speed = tiles(p, 'speed', 3), wait = param(p, 'wait', 1);
  const up = (1.2 * lift) / speed, drive = across ? Math.max(0.5, (1.2 * Math.abs(across)) / speed) : 0;
  return { lift, across, times: [wait, up, PAUSE, drive, wait, drive, PAUSE, up] as const };
}
/** Up from where it was loaded, along the rail, and the same way back. */
function beam(p: Piece, time: number): Rect {
  const { lift, across, times } = plan(p), round = times.reduce((a, b) => a + b, 0);
  let t = into(time + param(p, 'phase', 0) * round, round), phase = 0;
  while (phase < 7 && t >= times[phase]!) t -= times[phase++]!;
  const u = times[phase] ? ease(t / times[phase]!) : 1;
  const up = [0, u, 1, 1, 1, 1, 1, 1 - u][phase]!, out = [0, 0, 0, u, 1, 1 - u, 0, 0][phase]!;
  return shifted(plankRect(p), across * out, -lift * up);
}
const loaded = (r: Rect): Rect => ({ x: r.x, y: r.y - HOOK - 4, w: r.w, h: HOOK + 4 + r.h });

/** A steel beam on a hook. It works all night, whether somebody rides on it or not. */
export const crane: PieceDef<State> = {
  type: 'landmark.crane', name: 'Crane', role: 'support', danger: 0.1, home: 'night-shift',
  size: { cols: 4, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 6, rows: 1 },
  params: [
    { key: 'lift', label: 'Hoists', min: 1, max: 12, step: 1, default: 4, unit: 'tiles' },
    { key: 'across', label: 'Drives', min: -20, max: 20, step: 1, default: -4, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 1.5, max: 6, step: 0.5, default: 3, unit: 'tiles/s' },
    { key: 'wait', label: 'Waits', min: 0.5, max: 3, step: 0.25, default: 1, unit: 's' },
    PHASE,
  ],
  reach: p => {
    const { lift, across } = plan(p), low = plankRect(p), high = shifted(low, 0, -lift);
    return [high, shifted(high, across, 0)].map(loaded).reduce(around, loaded(low));
  },
  occupies: p => {
    const { lift, across } = plan(p), low = plankRect(p), high = shifted(low, 0, -lift);
    return [around(loaded(low), loaded(high)), ...slices(Math.abs(across) / 32, u => loaded(shifted(high, across * u, 0)))];
  },
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => [ride(beam(piece, s.t), beam(piece, s.t - STEP))],
  draw: (g, { piece, state: s }, view) => {
    const { lift, across } = plan(piece), home = plankRect(piece), r = beam(piece, s.t), mid = r.x + r.w / 2;
    const rail = home.y - lift - TOP, from = home.x + home.w / 2 + Math.min(0, across) - 22, long = Math.abs(across) + 44;
    // where it puts its load down
    for (const x of [home.x + 2, home.x + home.w - 6]) if (home.y - r.y > 8) { px(g, T.outline, x, home.y + 1, 4, 2); px(g, T.line, x, home.y, 4, 2); }
    girder(g, from, rail, long);
    // the trolley, the cable and the hook block
    const cable = Math.round(r.y) - HOOK - rail - 12;
    for (const x of [mid - 3, mid + 2]) { px(g, T.outline, x - 1, rail + 12, 3, cable); px(g, T.line, x, rail + 12, 1, cable); }
    px(g, T.outline, mid - 11, rail + 4, 22, 11);
    px(g, COLOR.panel, mid - 10, rail + 5, 20, 9);
    ditherRect(g, { x: mid - 10, y: rail + 11, w: 20, h: 3 }, COLOR.gold, 0.5);
    const moving = beam(piece, s.t - STEP).x !== r.x || beam(piece, s.t - STEP).y !== r.y;
    px(g, moving && (view.calm || Math.floor(view.time * 4) % 2) ? COLOR.gold : COLOR.dim, mid - 1, rail + 7, 2, 2);
    for (const side of [-1, 1]) chain(g, { x: mid, y: r.y - HOOK + 4 }, { x: mid + side * (r.w / 2 - 5), y: r.y });
    hub(g, mid, r.y - HOOK);
    at(g, r.x, r.y, () => {
      plank(g, r.w, { seed: 1 });
      for (let x = 6; x < r.w - 6; x += 10) px(g, T.deep, x, 3, 5, 2);
    });
  },
};

/** The rail the trolley runs on, hanging from the roof of the hall. */
function girder(g: G, x: number, y: number, w: number): void {
  for (const at of [x + 5, x + w - 7]) { px(g, T.outline, at - 1, 0, 4, y); px(g, T.line, at, 0, 2, y); }
  px(g, T.outline, x - 1, y - 1, w + 2, 9);
  px(g, T.dark, x, y, w, 7);
  px(g, T.line, x, y, w, 1);
  px(g, T.line, x, y + 6, w, 1);
  for (let i = 0; i < w - 7; i++) px(g, T.line, x + i, y + 1 + Math.abs((i % 10) - 5));
}
