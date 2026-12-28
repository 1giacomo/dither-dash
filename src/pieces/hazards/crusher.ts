import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef } from '../../core/types';
import { ditherRamp } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { box } from '../kit';
import { beat, blink, clocked, drawTeeth, PHASE, reader, speedOf, sum, WARN, type Clock } from './parts';

const params: ParamSpec[] = [
  { key: 'range', label: 'Drop', min: 1, max: 10, step: 1, default: 3, unit: 'tiles' },
  { key: 'rest', label: 'Waits for', min: 0.6, max: 4, step: 0.1, default: 1, unit: 's' },
  { key: 'rise', label: 'Rising speed', min: 1, max: 5, step: 0.5, default: 2, unit: 'tiles/s' },
  PHASE,
];
const num = reader(params);
const FALL = 1500;   // px/s²
const TEETH = 5;     // px, drawn inside the body so that it lands flat

const drop = (p: Piece) => num(p, 'range') * TILE;
/** Waiting at the top, about to fall, falling, lying on the ground, rising. */
const rhythm = (p: Piece) => [num(p, 'rest'), WARN, Math.sqrt((2 * drop(p)) / FALL), 0.4, num(p, 'range') / num(p, 'rise')];
const WARNING = 1, FALLING = 2, DOWN = 3;

/** How far below its place, in px. */
function fallen(p: Piece, t: number): number {
  const { step, since, u } = beat(t, rhythm(p));
  if (step <= WARNING) return 0;
  return step === FALLING ? (FALL / 2) * since * since : step === DOWN ? drop(p) : drop(p) * (1 - u);
}

/** Solid all round: one can ride on top. It only kills underneath, and only on the way down. */
export const crusher: PieceDef<Clock> = {
  type: 'hazard.crusher', name: 'Crusher', role: 'hazard', danger: 0.5,
  size: { cols: 2, rows: 2 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 3 }, params,
  reach: p => { const r = pieceRect(p); return { ...r, h: r.h + drop(p) }; },
  ...clocked(p => sum(rhythm(p))),
  colliders: rt => {
    const p = rt.piece, t = rt.state.t, r = pieceRect(p), y = r.y + fallen(p, t);
    const vy = speedOf(s => fallen(p, s), t), list = [box({ ...r, y }, 'solid', { vy })];
    if (beat(t, rhythm(p)).step === FALLING) {
      // looks one tick ahead, so it touches the player before the solid block pushes them aside
      const bottom = y + r.h, h = Math.min(TEETH + vy * STEP, r.y + r.h + drop(p) - bottom);
      if (h > 0) list.push(box({ x: r.x + 3, y: bottom, w: r.w - 6, h }, 'hazard', { part: 1, vy }));
    }
    return list;
  },
  draw: (g, rt, view) => {
    const p = rt.piece, t = rt.state.t, r = pieceRect(p), { step } = beat(t, rhythm(p));
    const warning = step === WARNING, awake = warning || step === FALLING;
    const shake = warning && !view.calm ? (Math.floor(view.time * 30) % 2 ? 1 : -1) : 0;
    const x = r.x + shake, y = Math.round(r.y + fallen(p, t)), end = r.y + r.h + drop(p);
    // two rails show how far it will come down
    g.fillStyle = COLOR.crimson;
    for (const rail of [r.x + 2, r.x + r.w - 4]) {
      for (let at = r.y; at < end; at += 4) g.fillRect(rail, at, 2, 2);
    }
    ditherRamp(g, { x, y, w: r.w, h: r.h - TEETH }, [COLOR.red, COLOR.crimson, COLOR.crimson, COLOR.night]);
    g.fillStyle = COLOR.gold;
    g.fillRect(x, y, r.w, 2);
    g.fillStyle = COLOR.night;
    g.fillRect(x, y + 2, 1, r.h - TEETH - 2);
    g.fillRect(x + r.w - 1, y + 2, 1, r.h - TEETH - 2);
    // a row of teeth, hanging down
    g.fillRect(x, y + r.h - TEETH, r.w, TEETH);
    g.save();
    g.transform(1, 0, 0, -1, x, y + r.h - TEETH);
    drawTeeth(g, 0, 0, r.w, TEETH, view, { dull: !awake });
    g.restore();
    // two eyes: asleep, wide open, or squinting on the way back up
    const mid = x + r.w / 2, eye = y + Math.max(4, Math.round((r.h - TEETH) * 0.42)), gap = Math.max(2, Math.round(r.w / 8));
    const open = awake ? 4 : step === DOWN ? 1 : 2;
    g.fillStyle = COLOR.night;
    g.fillRect(mid - gap - 5, eye - 1, 6, 6);
    g.fillRect(mid + gap - 1, eye - 1, 6, 6);
    g.fillStyle = awake && blink(view) ? COLOR.ink : COLOR.red;
    g.fillRect(mid - gap - 4, eye + 4 - open, 4, open);
    g.fillRect(mid + gap, eye + 4 - open, 4, open);
  },
};
