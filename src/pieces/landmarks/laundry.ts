import type { Collider, Piece, PieceDef, Rect, Vec } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { T } from '../../design/theme';
import { param } from '../kit';
import { into, PHASE, PLANK, tiles, TURN, turnOf } from '../platforms/common';
import { px } from '../platforms/look';
import { disc, ride, stamp, type G } from './parts';

type State = { t: number };

const WIDE = 28, LONG = 19;    // px, something that hangs there: how wide, and how far down
const WHEEL = 20;              // px, the radius of the pulleys: the line comes back twice as far below
const EVERY = 4.5 * TILE;      // px from one to the next

const room = (p: Piece): Rect => { const r = pieceRect(p); return { ...r, h: 2 * WHEEL + PLANK + LONG }; };
interface Line { x: number; y: number; long: number; lap: number }
/** The way of the middle of a peg: over to the right above, around the pulley, and back below. */
function line(p: Piece): Line {
  const r = pieceRect(p), x = r.x + WHEEL + WIDE / 2, long = Math.max(TILE, r.w - 2 * WHEEL - WIDE);
  return { x, y: r.y + WHEEL, long, lap: 2 * long + 2 * Math.PI * WHEEL };
}
function place({ x, y, long, lap }: Line, way: number): Vec {
  const s = into(way, lap), bend = Math.PI * WHEEL;
  if (s < long) return { x: x + s, y: y - WHEEL };
  if (s < long + bend) { const a = (s - long) / WHEEL; return { x: x + long + Math.sin(a) * WHEEL, y: y - Math.cos(a) * WHEEL }; }
  if (s < 2 * long + bend) return { x: x + 2 * long + bend - s, y: y + WHEEL };
  const a = (s - 2 * long - bend) / WHEEL;
  return { x: x - Math.sin(a) * WHEEL, y: y + Math.cos(a) * WHEEL };
}
const count = (l: Line) => Math.max(2, Math.floor(l.lap / EVERY));
/** Where one hangs at a time. Over to the right above, or to the left when it turns the other way. */
function hung(p: Piece, l: Line, t: number, i: number): Rect {
  const at = place(l, tiles(p, 'speed', 3.5) * t + (param(p, 'phase', 0) + i) * (l.lap / count(l))), { x, w } = pieceRect(p);
  return { x: (turnOf(p) > 0 ? at.x : 2 * x + w - at.x) - WIDE / 2, y: at.y, w: WIDE, h: PLANK };
}

/** A washing line on two pulleys across a yard. What hangs there carries you over, and back again. */
export const laundry: PieceDef<State> = {
  type: 'landmark.laundry', name: 'Washing line', role: 'support', danger: 0.05, home: 'laundry-day',
  size: { cols: 14, rows: 4 }, minSize: { cols: 8, rows: 4 }, maxSize: { cols: 24, rows: 4 },
  params: [
    { key: 'speed', label: 'Speed', min: 1.5, max: 6, step: 0.5, default: 3.5, unit: 'tiles/s' },
    TURN, PHASE,
  ],
  reach: room,
  occupies: p => [room(p)],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const l = line(piece);
    return Array.from({ length: count(l) }, (_, i): Collider => ride(hung(piece, l, s.t, i), hung(piece, l, s.t - STEP, i), i));
  },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), l = line(piece), turn = (tiles(piece, 'speed', 3.5) * s.t) / WHEEL * turnOf(piece), y = Math.round(l.y);
    for (const at of [y - WHEEL, y + WHEEL]) { px(g, T.outline, l.x, at + 2, r.w - 2 * (l.x - r.x), 2); px(g, ROPE, l.x, at + 1, r.w - 2 * (l.x - r.x), 1); }
    for (const x of [l.x, r.x + r.w - (l.x - r.x)]) pulley(g, x, y, turn);
    for (let i = 0; i < count(l); i++) garment(g, hung(piece, l, s.t, i), i, view.calm ? 0 : Math.sin(view.time * 2.4 + i * 1.7));
  },
};

const ROPE = '#f4e6c4', IRON = ['#8d8f86', '#5d625f', '#383f42'] as const;
function pulley(g: G, x: number, y: number, turn: number): void {
  disc(g, T.outline, x, y, WHEEL + 1);
  disc(g, IRON[1], x, y, WHEEL);
  disc(g, T.outline, x, y, WHEEL - 3);
  for (let i = 0; i < 3; i++) for (let r = -WHEEL + 3; r < WHEEL - 2; r++) px(g, IRON[i ? 1 : 0], x + Math.cos(turn + (i * Math.PI) / 3) * r - 1, y + Math.sin(turn + (i * Math.PI) / 3) * r - 1, 2, 2);
  disc(g, IRON[0], x, y, 4);
  disc(g, IRON[2], x, y, 2);
}

/** What hangs there, in letters: a = its color, b = the same in the shade, w = something on it. 14 wide, drawn twice as big. */
const CLOTHES: readonly (readonly string[])[] = [
  ['.aaaa..aaaab.', 'aaaaaaaaaaabb', 'aa.aawwwab.bb', '...aawawab...', '...aawwwab...', '...aaaaabb...', '...aaaaabb...', '...aaaabbb...'], // a shirt
  ['aaaaaaaaaaaab', 'awwawwawwawab', 'aaaaaaaaaaaab', 'awwawwawwawab', 'aaaaaaaaaaaab', 'awwawwawwawab', 'aaaaaaaaaaabb', 'bbbbbbbbbbbbb'], // a sheet
  ['..aaaaaaaab..', '..wwwwwwwww..', '..aaaabaaab..', '..aaab.aaab..', '..aaab.aaab..', '..aaab.aaab..', '..aaab.aaab..', '..aabb.aabb..'], // trousers
  ['.aab..aab....', '.aab..aab.aab', '.wwb..wwb.aab', '.aab..aab.wwb', '.aaaa.aaaaaab', '.bbaa.bbaaaaa', '..........bba', '.............'], // socks
  ['...aa...ab...', '...aaaaaab...', '...aaaaabb...', '....wwwww....', '...aaaaabb...', '..aaaaaaabb..', '.aaaaaaaaabb.', '.awawawawabb.'], // a dress
];
const DYE = [['#e0523e', '#a83432'], ['#f4f1e4', '#c3c5c2'], ['#3f6ea8', '#2b4b7c'], ['#f0b541', '#bb7f2c'], ['#4a9a78', '#2f6c59'], ['#d98aa8', '#a65d83']] as const;

/** Its upper edge is a rail one can stand on. Below that it sways. */
function garment(g: G, r: Rect, i: number, sway: number): void {
  const x = Math.round(r.x), y = Math.round(r.y), [color, shade] = DYE[i % DYE.length]!, rows = CLOTHES[i % CLOTHES.length]!;
  const print = color === DYE[1]![0] ? '#7fa9cf' : '#fff6de';
  rows.forEach((row, k) => {
    const lean = Math.round((sway * k) / 4);
    stamp(g, [row], x + 2 + lean - 1, y + PLANK - 1 + k * 2, { a: T.outline, b: T.outline, w: T.outline }, 2);
    stamp(g, [row], x + 2 + lean, y + PLANK - 1 + k * 2, { a: color, b: shade, w: print }, 2);
  });
  px(g, T.outline, x - 1, y - 1, WIDE + 2, PLANK + 1);
  px(g, '#b98549', x, y, WIDE, PLANK - 1);
  ditherRect(g, { x, y: y + 3, w: WIDE, h: 2 }, '#7a5638', 0.5);
  px(g, T.edge, x, y, WIDE, 2);
  for (const at of [3, WIDE - 6]) { px(g, T.outline, x + at - 1, y + 1, 5, 7); px(g, '#e3b36a', x + at, y + 2, 3, 5); }
}
