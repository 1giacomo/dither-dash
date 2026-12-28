import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef } from '../../core/types';
import { COLOR } from '../../design/palette';
import { box, ownTiles } from '../kit';
import { ahead, along, beat, blink, clocked, drawTeeth, PHASE, reader, sum, upright, WARN, type Clock } from './parts';

const TALL = 11;      // px, as drawn
const DEADLY = 7;     // px that kill: forgiving, smaller than it looks
const INSET = 3;

export const spikes: PieceDef = {
  type: 'hazard.spikes', name: 'Spikes', role: 'hazard', danger: 0.25,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  rotations: [0, 1, 2, 3], needsSurface: true,
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(ahead(pieceRect(rt.piece), rt.piece.rot, 0, DEADLY, INSET), 'hazard')],
  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), long = along(r, rt.piece.rot);
    upright(g, r, rt.piece.rot);
    drawTeeth(g, -long / 2, -1, long, TALL - 1, view);
    g.fillStyle = COLOR.night;
    g.fillRect(-long / 2, -1, long, 1);
  },
};

const params: ParamSpec[] = [
  { key: 'rest', label: 'Hidden for', min: 0.8, max: 4, step: 0.1, default: 1.2, unit: 's' },
  { key: 'out', label: 'Out for', min: 0.3, max: 2.5, step: 0.1, default: 0.9, unit: 's' },
  PHASE,
];
const num = reader(params);
/** Hidden, about to come, coming, out, going back. */
const rhythm = (p: Piece) => [num(p, 'rest'), WARN, 0.06, num(p, 'out'), 0.15];
const HIDDEN = 0, WARNING = 1, COMING = 2, OUT = 3;

/** How far out they are, 0…1. */
function out(p: Piece, t: number): number {
  const { step, u } = beat(t, rhythm(p));
  return step <= WARNING ? 0 : step === COMING ? u : step === OUT ? 1 : 1 - u;
}

export const popspikes: PieceDef<Clock> = {
  type: 'hazard.popspikes', name: 'Pop-up spikes', role: 'hazard', danger: 0.3,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  rotations: [0, 1, 2, 3], needsSurface: true, params,
  reach: ownTiles,
  ...clocked(p => sum(rhythm(p))),
  colliders: rt => {
    const p = rt.piece, now = out(p, rt.state.t);
    return now > 0.3 ? [box(ahead(pieceRect(p), p.rot, 0, DEADLY * now, INSET), 'hazard')] : [];
  },
  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), long = along(r, p.rot), left = -long / 2;
    const { step } = beat(rt.state.t, rhythm(p)), warning = step === WARNING;
    // the tips peek out as a warning
    const shown = warning ? 4 : out(p, rt.state.t) * TALL;
    upright(g, r, p.rot);
    if (shown > 0) drawTeeth(g, left, -3, long, TALL - 1, view, { sunk: TALL - shown });
    // the plate they come from, with one slot per spike
    g.fillStyle = COLOR.crimson;
    g.fillRect(left, -3, long, 3);
    g.fillStyle = warning && blink(view) ? COLOR.ink : step === HIDDEN ? COLOR.night : COLOR.red;
    for (let x = left + 2; x < long / 2; x += 8) g.fillRect(x, -3, 4, 2);
  },
};
