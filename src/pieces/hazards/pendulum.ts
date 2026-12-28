import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef, Vec } from '../../core/types';
import { COLOR } from '../../design/palette';
import { clocked, disc, dot, drawChain, mix, PHASE, reader, sprite, stamp, union, type Clock } from './parts';

const params: ParamSpec[] = [
  { key: 'length', label: 'Chain length', min: 2, max: 9, step: 0.5, default: 3.5, unit: 'tiles' },
  { key: 'swing', label: 'Swing to each side', min: 20, max: 85, step: 5, default: 55, unit: '°' },
  { key: 'lap', label: 'Time per swing', min: 1.6, max: 6, step: 0.2, default: 2.6, unit: 's' },
  PHASE,
];
const num = reader(params);
const BLADE = 15;   // px from its middle to the cutting edge, and to both horns
const rad = (degrees: number) => (degrees * Math.PI) / 180;

const pivot = (p: Piece): Vec => { const r = pieceRect(p); return { x: r.x + r.w / 2, y: r.y + 4 }; };
/** The angle from straight down. Slowest at both ends, fastest at the bottom. */
const angleAt = (p: Piece, t: number) => rad(num(p, 'swing')) * Math.sin((t / num(p, 'lap')) * 2 * Math.PI);

/** A point of the blade: `out` px along the chain and `across` px to the side. */
function point(p: Piece, angle: number, out: number, across: number): Vec {
  const o = pivot(p), s = Math.sin(angle), c = Math.cos(angle);
  return { x: o.x + s * out + c * across, y: o.y + c * out - s * across };
}

/** A half moon with its edge away from the chain, painted at every angle without turning the canvas. */
function blade(angle: number): HTMLCanvasElement {
  const step = Math.round((angle * 180) / Math.PI / 3), a = rad(step * 3), s = Math.sin(a), c = Math.cos(a), size = BLADE * 2 + 2;
  return sprite(`pendulum/${step}`, size, size, (x, y) => {
    const dx = x + 0.5 - size / 2, dy = y + 0.5 - size / 2;
    const out = dx * s + dy * c, across = dx * c - dy * s, r = Math.hypot(out, across);
    // horns curve up a little towards the chain
    if (r > BLADE || out < 2 - Math.abs(across) * 0.45) return Math.abs(across) < 2.5 && out > -5 && out <= 2 ? COLOR.crimson : null;
    if (r > BLADE - 2) return COLOR.ink;
    return mix([COLOR.night, COLOR.crimson, COLOR.red], (r / BLADE) * 2.4 - 0.2, x, y);
  });
}

export const pendulum: PieceDef<Clock> = {
  type: 'hazard.pendulum', name: 'Swinging blade', role: 'hazard', danger: 0.6,
  size: { cols: 1, rows: 1 }, params,
  reach: p => {
    const o = pivot(p), long = num(p, 'length') * TILE, most = rad(num(p, 'swing'));
    const wide = Math.sin(most) * long + BLADE + 1, top = o.y + Math.cos(most) * long - BLADE - 1;
    return union(pieceRect(p), { x: o.x - wide, y: top, w: wide * 2, h: o.y + long + BLADE + 1 - top });
  },
  ...clocked(p => num(p, 'lap')),
  colliders: rt => {
    // three small circles follow the half moon
    const p = rt.piece, angle = angleAt(p, rt.state.t), long = num(p, 'length') * TILE;
    return [disc(point(p, angle, long + 6, 0), 12, 0), disc(point(p, angle, long + 3, -7), 9, 1), disc(point(p, angle, long + 3, 7), 9, 2)];
  },
  draw: (g, rt) => {
    const p = rt.piece, o = pivot(p), angle = angleAt(p, rt.state.t), long = num(p, 'length') * TILE;
    drawChain(g, o, point(p, angle, long - 4, 0));
    g.fillStyle = COLOR.crimson;
    g.fillRect(o.x - 6, o.y - 4, 12, 3);
    dot(g, o.x, o.y, 6, COLOR.crimson);
    dot(g, o.x, o.y, 2, COLOR.ink);
    stamp(g, blade(angle), point(p, angle, long, 0));
  },
};
