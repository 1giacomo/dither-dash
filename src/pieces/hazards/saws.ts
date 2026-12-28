import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef, Vec } from '../../core/types';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { ownTiles } from '../kit';
import { around, clocked, disc, dot, drawBlade, drawChain, hot, middle, PHASE, reader, union, type Clock } from './parts';

/** The deadly circle is this much smaller than the blade. */
const FORGIVE = 5;

// ── In place ──────────────────────────────────────────────────────────────

const sawSize = (p: Piece) => Math.min(p.cols, p.rows) * TILE;

export const saw: PieceDef = {
  type: 'hazard.saw', name: 'Saw', role: 'hazard', danger: 0.35,
  size: { cols: 2, rows: 2 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 4 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [disc(middle(pieceRect(rt.piece)), sawSize(rt.piece) - FORGIVE)],
  draw: (g, rt, view) => drawBlade(g, middle(pieceRect(rt.piece)), sawSize(rt.piece), view),
};

// ── On a track ────────────────────────────────────────────────────────────

const trackParams: ParamSpec[] = [
  { key: 'speed', label: 'Speed', min: 1, max: 8, step: 0.5, default: 3, unit: 'tiles/s' },
  { key: 'blade', label: 'Blade size', min: 1, max: 2.5, step: 0.5, default: 1.5, unit: 'tiles' },
  PHASE,
];
const track = reader(trackParams);
const bladeSize = (p: Piece) => track(p, 'blade') * TILE;

/** The two ends the middle of the blade moves between. The track follows the longer side. */
function ends(p: Piece): [Vec, Vec] {
  const r = pieceRect(p), m = middle(r), half = Math.max(0, (Math.max(r.w, r.h) - bladeSize(p)) / 2);
  return r.w >= r.h
    ? [{ x: m.x - half, y: m.y }, { x: m.x + half, y: m.y }]
    : [{ x: m.x, y: m.y - half }, { x: m.x, y: m.y + half }];
}
/** There and back. */
function trackRound(p: Piece): number {
  const [a, b] = ends(p);
  return Math.max(0.5, (2 * (b.x - a.x + b.y - a.y)) / (track(p, 'speed') * TILE));
}
/** Slows down before it turns round, so the turn can be read. */
function trackBlade(p: Piece, t: number): Vec {
  const [a, b] = ends(p), u = 0.5 - 0.5 * Math.cos((t / trackRound(p)) * 2 * Math.PI);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

export const sawtrack: PieceDef<Clock> = {
  type: 'hazard.sawtrack', name: 'Saw on a track', role: 'hazard', danger: 0.55,
  size: { cols: 5, rows: 1 }, minSize: { cols: 3, rows: 1 }, maxSize: { cols: 12, rows: 1 },
  rotations: [0, 1], params: trackParams,
  reach: p => {
    const [a, b] = ends(p), half = bladeSize(p) / 2;
    return union(pieceRect(p), union(around(a, half), around(b, half)));
  },
  ...clocked(trackRound),
  colliders: rt => [disc(trackBlade(rt.piece, rt.state.t), bladeSize(rt.piece) - FORGIVE)],
  draw: (g, rt, view) => {
    const [a, b] = ends(rt.piece);
    g.fillStyle = COLOR.night;
    g.fillRect(a.x - 3, a.y - 3, b.x - a.x + 6, b.y - a.y + 6);
    ditherRect(g, { x: a.x - 2, y: a.y - 2, w: b.x - a.x + 4, h: b.y - a.y + 4 }, COLOR.crimson, 0.6);
    g.fillStyle = COLOR.night;
    g.fillRect(a.x - 1, a.y - 1, b.x - a.x + 2, b.y - a.y + 2);
    for (const end of [a, b]) dot(g, end.x, end.y, 6, COLOR.crimson);
    drawBlade(g, trackBlade(rt.piece, rt.state.t), bladeSize(rt.piece), view);
  },
};

// ── On an arm ─────────────────────────────────────────────────────────────

const armParams: ParamSpec[] = [
  { key: 'arm', label: 'Arm length', min: 1.5, max: 5, step: 0.5, default: 2.5, unit: 'tiles' },
  { key: 'lap', label: 'Time per lap', min: 1.6, max: 8, step: 0.2, default: 3, unit: 's' },
  { key: 'blades', label: 'Blades', min: 1, max: 3, step: 1, default: 1 },
  { key: 'reverse', label: 'Counterclockwise', min: 0, max: 1, step: 1, default: 0 },
  PHASE,
];
const arm = reader(armParams);
const ARM_BLADE = 20; // px

function armBlades(p: Piece, t: number): Vec[] {
  const hub = middle(pieceRect(p)), long = arm(p, 'arm') * TILE, count = arm(p, 'blades');
  const turn = (t / arm(p, 'lap')) * (arm(p, 'reverse') ? -1 : 1);
  return Array.from({ length: count }, (_, i) => {
    const angle = (turn + i / count) * 2 * Math.PI;
    return { x: hub.x + Math.cos(angle) * long, y: hub.y + Math.sin(angle) * long };
  });
}

/** Only the blades kill. Arm and hub are safe to touch. */
export const sawarm: PieceDef<Clock> = {
  type: 'hazard.sawarm', name: 'Saw on an arm', role: 'hazard', danger: 0.7,
  size: { cols: 1, rows: 1 }, params: armParams,
  reach: p => around(middle(pieceRect(p)), arm(p, 'arm') * TILE + ARM_BLADE / 2),
  ...clocked(p => arm(p, 'lap')),
  colliders: rt => armBlades(rt.piece, rt.state.t).map((at, i) => disc(at, ARM_BLADE - FORGIVE, i)),
  draw: (g, rt, view) => {
    const hub = middle(pieceRect(rt.piece)), blades = armBlades(rt.piece, rt.state.t);
    for (const at of blades) drawChain(g, hub, at);
    dot(g, hub.x, hub.y, 10, COLOR.crimson);
    dot(g, hub.x, hub.y, 8, COLOR.night);
    dot(g, hub.x, hub.y, 4, hot(view, rt.piece.id));
    for (const at of blades) drawBlade(g, at, ARM_BLADE, view, !!arm(rt.piece, 'reverse'));
  },
};
