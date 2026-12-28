import type { Piece, PieceDef, Vec } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, plankRect, shifted, tiles } from './common';
import { arrow, at, plank, px, wire, type Direction } from './look';

/** `gone` = px from home, `was` = the same a tick ago, `idle` = seconds since somebody stood on it. */
type State = { gone: number; was: number; speed: number; idle: number; on: boolean };

const WAYS: readonly (Vec & { name: Direction })[] = [
  { name: 'up', x: 0, y: -1 }, { name: 'right', x: 1, y: 0 }, { name: 'down', x: 0, y: 1 }, { name: 'left', x: -1, y: 0 },
];
const way = (p: Piece) => WAYS[Math.max(0, Math.min(3, Math.round(param(p, 'way', 0))))]!;
const distance = (p: Piece) => tiles(p, 'distance', 5);
const GAIN = 14 * TILE; // px/s², speeding up and slowing down
const PATIENCE = 0.15;  // s, a small hop on it doesn't count as leaving

const there = (p: Piece, gone: number) => shifted(plankRect(p), way(p).x * gone, way(p).y * gone);

/** Waits for you. Goes to the other end while you stand on it, comes back when you leave. */
export const lift: PieceDef<State> = {
  type: 'platform.lift', name: 'Lift', role: 'support', danger: 0.05,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'way', label: 'Goes (0 up, 1 right, 2 down, 3 left)', min: 0, max: 3, step: 1, default: 0 },
    { key: 'distance', label: 'Distance', min: 1, max: 12, step: 1, default: 5, unit: 'tiles' },
    { key: 'speed', label: 'Top speed', min: 1, max: 6, step: 0.5, default: 3, unit: 'tiles/s' },
    { key: 'wait', label: 'Returns after', min: 0.5, max: 5, step: 0.5, default: 1, unit: 's' },
  ],
  reach: p => around(plankRect(p), there(p, distance(p))),
  create: () => ({ gone: 0, was: 0, speed: 0, idle: 99, on: false }),
  step: ({ piece, state: s }, dt) => {
    s.idle = s.on ? 0 : s.idle + dt;
    s.on = false;
    s.was = s.gone;
    const heading = s.idle < PATIENCE ? 1 : s.idle >= param(piece, 'wait', 1) ? -1 : 0;
    const left = heading > 0 ? distance(piece) - s.gone : heading < 0 ? s.gone : 0;
    // as fast as allowed, but never faster than it can still brake
    const wanted = heading * Math.min(tiles(piece, 'speed', 3), Math.sqrt(2 * GAIN * left));
    s.speed = s.speed < wanted ? Math.min(wanted, s.speed + GAIN * dt) : Math.max(wanted, s.speed - GAIN * dt);
    s.gone = Math.max(0, Math.min(distance(piece), s.gone + s.speed * dt));
  },
  colliders: ({ piece, state: s }) => {
    const v = (s.gone - s.was) / STEP;
    return [box(there(piece, s.gone), 'oneway', { vx: way(piece).x * v, vy: way(piece).y * v })];
  },
  onContact: ({ state: s }, contact) => { if (contact.side === 'bottom') s.on = true; },
  draw: (g, { piece, state: s }) => {
    const home = plankRect(piece), end = there(piece, distance(piece)), r = there(piece, s.gone);
    const mid = r.w / 2, side = way(piece).x !== 0, busy = s.on || s.idle < PATIENCE;
    // a ladder, unlike the dotted track of the ones that never stop
    for (const o of [-2, 2]) {
      const a = { x: home.x + mid + (side ? 0 : o), y: home.y + 3 + (side ? o : 0) };
      wire(g, a, { x: a.x + end.x - home.x, y: a.y + end.y - home.y });
    }
    const steps = distance(piece) / 8;
    for (let i = 0; i <= steps; i++) {
      const x = home.x + mid + way(piece).x * i * 8, y = home.y + 3 + way(piece).y * i * 8;
      px(g, T.line, side ? x : x - 1, side ? y - 1 : y, side ? 1 : 3, side ? 3 : 1);
    }
    const tip = { x: end.x + mid + way(piece).x * 8, y: end.y + 3 + way(piece).y * 8 };
    arrow(g, way(piece).name, tip.x + 1, tip.y + 1, T.outline);
    arrow(g, way(piece).name, tip.x, tip.y, busy ? COLOR.gold : T.line);
    at(g, r.x, r.y, () => {
      plank(g, r.w, { seed: piece.id });
      px(g, COLOR.panel, mid - 7, 2, 14, 4);
      arrow(g, way(piece).name, mid, 4, busy ? COLOR.ink : COLOR.gold);
      for (const x of [mid - 6, mid + 4]) px(g, busy ? COLOR.gold : COLOR.dim, x, 3, 2, 2); // lamps: it knows you are there
    });
  },
};
