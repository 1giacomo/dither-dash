import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef, Vec } from '../../core/types';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { clocked, disc, dot, drawChain, mix, PHASE, reader, sprite, stamp, union, type Clock } from './parts';

const params: ParamSpec[] = [
  { key: 'length', label: 'Chain length', min: 2, max: 9, step: 0.5, default: 3.5, unit: 'tiles' },
  { key: 'swing', label: 'Swing to each side', min: 20, max: 85, step: 5, default: 55, unit: '°' },
  { key: 'lap', label: 'Time per swing', min: 1.6, max: 6, step: 0.2, default: 2.6, unit: 's' },
  PHASE,
];
const num = reader(params);
const BLADE = 15;   // px from its middle to the cutting edge
const rad = (degrees: number) => (degrees * Math.PI) / 180;

const pivot = (p: Piece): Vec => { const r = pieceRect(p); return { x: r.x + r.w / 2, y: r.y + 4 }; };
/** The angle from straight down. Slowest at both ends, fastest at the bottom. */
const angleAt = (p: Piece, t: number) => rad(num(p, 'swing')) * Math.sin((t / num(p, 'lap')) * 2 * Math.PI);

/** A point of the blade: `out` px along the chain and `across` px to the side. */
function point(p: Piece, angle: number, out: number, across: number): Vec {
  const o = pivot(p), s = Math.sin(angle), c = Math.cos(angle);
  return { x: o.x + s * out + c * across, y: o.y + c * out - s * across };
}

/** An axe head with its edge away from the chain, painted at every angle without turning the canvas. */
function blade(angle: number): HTMLCanvasElement {
  const step = Math.round((angle * 180) / Math.PI / 3), a = rad(step * 3), s = Math.sin(a), c = Math.cos(a), size = BLADE * 2 + 2;
  return sprite(`pendulum/${step}`, size, size, (x, y) => {
    const dx = x + 0.5 - size / 2, dy = y + 0.5 - size / 2;
    const out = dx * s + dy * c, across = dx * c - dy * s, r = Math.hypot(out, across);
    // narrow at the chain, flaring out to the cutting edge
    if (r > BLADE || out < -5 || Math.abs(across) > 3.5 + 11 * Math.max(0, out / 11) ** 2) return null;
    if (r > BLADE - 2.2) return COLOR.ink;
    if (r > BLADE - 3.4) return COLOR.crimson;
    if (out < -1) return COLOR.crimson;
    return mix([COLOR.night, COLOR.crimson, COLOR.red, COLOR.red], out / 5 + 0.4, x, y);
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
    // three small circles follow the edge
    const p = rt.piece, angle = angleAt(p, rt.state.t), long = num(p, 'length') * TILE;
    return [disc(point(p, angle, long + 6, 0), 12, 0), disc(point(p, angle, long + 9, -6), 7, 1), disc(point(p, angle, long + 9, 6), 7, 2)];
  },
  draw: (g, rt) => {
    const p = rt.piece, o = pivot(p), angle = angleAt(p, rt.state.t), long = num(p, 'length') * TILE;
    drawChain(g, o, point(p, angle, long - 4, 0));
    g.fillStyle = T.line;
    g.fillRect(o.x - 6, o.y - 4, 12, 3);
    dot(g, o.x, o.y, 6, T.line);
    dot(g, o.x, o.y, 2, T.outline);
    stamp(g, blade(angle), point(p, angle, long, 0));
  },
};
