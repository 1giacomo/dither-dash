import type { Collider, Piece, PieceDef, Rect, Vec } from '../../core/types';
import { HEIGHT, STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, into, PHASE, PLANK, tiles } from '../platforms/common';
import { at, px } from '../platforms/look';
import { disc, mast, middle, ride, rope, slices, type G } from './parts';

type State = { t: number };

const WHEEL = 20;             // px, half the distance between the ropes: enough for a cabin and a passenger to pass below another one
const WIDE = 30, ARM = 8;     // the cabin, and what it hangs from
const ROOM = 22;              // from the roof to the floor: one player with a hat
const TALL = ARM + ROOM + PLANK;

interface Line { a: Vec; b: Vec; along: Vec; up: Vec; long: number; lap: number }

/** The two wheels the rope runs around. The piece's own tiles hold the first one. */
function line(p: Piece): Line {
  const a = middle(pieceRect(p)), b = { x: a.x + tiles(p, 'across', -10), y: a.y + tiles(p, 'drop', 4) };
  const long = Math.hypot(b.x - a.x, b.y - a.y), along = long ? { x: (b.x - a.x) / long, y: (b.y - a.y) / long } : { x: 1, y: 0 };
  const flip = along.x < 0 ? -1 : 1;
  return { a, b, along, up: { x: along.y * flip, y: -along.x * flip }, long, lap: 2 * long + 2 * Math.PI * WHEEL };
}
/** The point `s` px along the rope: out on the upper side, around, and back on the lower one. */
function hook({ a, b, along, up, long, lap }: Line, s: number): Vec {
  const way = into(s, lap), bend = Math.PI * WHEEL;
  const from = (c: Vec, out: number, on: number): Vec =>
    ({ x: c.x + up.x * out * WHEEL + along.x * on, y: c.y + up.y * out * WHEEL + along.y * on });
  if (way < long) return from(a, 1, way);
  if (way < long + bend) { const r = (way - long) / WHEEL; return from(b, Math.cos(r), Math.sin(r) * WHEEL); }
  if (way < 2 * long + bend) return from(b, -1, -(way - long - bend));
  const r = (way - 2 * long - bend) / WHEEL;
  return from(a, -Math.cos(r), -Math.sin(r) * WHEEL);
}
/** As many cabins as wanted, but never so many that they touch. */
const count = (p: Piece, l: Line) => Math.max(1, Math.min(Math.round(param(p, 'cabins', 4)), Math.floor(l.lap / (WIDE + 14))));
const place = (p: Piece, l: Line, t: number, i: number) => hook(l, tiles(p, 'speed', 3) * t + (param(p, 'phase', 0) + i) * (l.lap / count(p, l)));

const roof = (q: Vec): Rect => ({ x: q.x - WIDE / 2, y: q.y + ARM, w: WIDE, h: PLANK });
const floor = (q: Vec): Rect => ({ x: q.x - WIDE / 2, y: q.y + ARM + ROOM, w: WIDE, h: PLANK });

/** Everything within a cabin's reach of a point between the two ropes. */
const room = (c: Vec): Rect => ({ x: c.x - WHEEL - WIDE / 2, y: c.y - WHEEL, w: 2 * WHEEL + WIDE, h: 2 * WHEEL + TALL });

/** Never stops and never turns back: down on one side of the wheel, up on the other. Ride inside or on the roof. */
export const gondola: PieceDef<State> = {
  type: 'landmark.gondola', name: 'Gondola lift', role: 'support', danger: 0.05, home: 'first-snow',
  size: { cols: 2, rows: 2 },
  params: [
    { key: 'across', label: 'To the other wheel, across', min: -30, max: 30, step: 1, default: -8, unit: 'tiles' },
    { key: 'drop', label: 'To the other wheel, down', min: -12, max: 12, step: 1, default: 3, unit: 'tiles' },
    { key: 'cabins', label: 'Cabins', min: 1, max: 10, step: 1, default: 4 },
    { key: 'speed', label: 'Speed', min: 1, max: 6, step: 0.5, default: 3, unit: 'tiles/s' },
    PHASE,
  ],
  reach: p => { const { a, b } = line(p); return around(room(a), room(b)); },
  occupies: p => {
    const { a, b, long } = line(p);
    return [room(a), room(b), ...slices(long / 24, u => room({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }))];
  },
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const l = line(piece), out: Collider[] = [];
    for (let i = 0; i < count(piece, l); i++) {
      const now = place(piece, l, s.t, i), before = place(piece, l, s.t - STEP, i);
      out.push(ride(floor(now), floor(before), i * 2), ride(roof(now), roof(before), i * 2 + 1));
    }
    return out;
  },
  draw: (g, { piece, state: s }, { bottom = HEIGHT }) => {
    const l = line(piece), { a, b, up } = l;
    for (const c of [a, b]) mast(g, c.x, c.y + 6, bottom);
    for (const side of [1, -1]) {
      const off = { x: up.x * WHEEL * side, y: up.y * WHEEL * side };
      rope(g, { x: a.x + off.x, y: a.y + off.y }, { x: b.x + off.x, y: b.y + off.y });
    }
    const turn = (tiles(piece, 'speed', 3) * s.t) / WHEEL;
    for (const c of [a, b]) wheel(g, c, turn * (l.along.x < 0 ? -1 : 1));
    for (let i = 0; i < count(piece, l); i++) cabin(g, place(piece, l, s.t, i), i);
  },
};

function wheel(g: G, c: Vec, turn: number): void {
  disc(g, T.outline, c.x, c.y, WHEEL + 1);
  disc(g, T.line, c.x, c.y, WHEEL);
  disc(g, T.deep, c.x, c.y, WHEEL - 3);
  for (let i = 0; i < 3; i++) for (let r = -WHEEL + 3; r < WHEEL - 2; r++) {
    px(g, T.line, c.x + Math.cos(turn + (i * Math.PI) / 3) * r - 1, c.y + Math.sin(turn + (i * Math.PI) / 3) * r - 1, 2, 2);
  }
  disc(g, COLOR.panel, c.x, c.y, 4);
  px(g, COLOR.gold, c.x - 1, c.y - 1, 2, 2);
}

/** Warm wood, so that it stands out from all the blue. Each one has a band in its own color. */
const WOOD = '#b5743c', SHADE = '#7d4a26', BANDS = ['#e9b04a', '#4fa08a', '#d9d2c0', '#8c6fb0'];

function cabin(g: G, q: Vec, i: number): void {
  at(g, q.x - WIDE / 2, q.y, () => {
    const mid = WIDE / 2, bottom = ARM + ROOM;
    px(g, T.outline, mid - 2, 0, 4, ARM);
    px(g, COLOR.dim, mid - 1, 0, 2, ARM);
    px(g, COLOR.panel, mid - 4, -3, 8, 5);
    px(g, COLOR.gold, mid - 1, -1, 2, 1);
    px(g, T.outline, -1, ARM - 1, WIDE + 2, ROOM + PLANK + 2);
    // the back wall, dark enough to see who is inside
    px(g, T.deep, 1, ARM + PLANK, WIDE - 2, ROOM - PLANK);
    for (const x of [4, 16]) {
      px(g, T.dark, x, ARM + 8, 10, 8);
      ditherRect(g, { x, y: ARM + 8, w: 10, h: 8 }, T.mid, 0.5);
      px(g, T.light, x + 1, ARM + 9, 3, 1);
      px(g, T.light, x + 1, ARM + 10, 1, 2);
    }
    for (const [x, color] of [[0, WOOD], [WIDE - 2, SHADE]] as const) px(g, color, x, ARM + PLANK, 2, ROOM - PLANK);
    // roof and floor: these hold you
    px(g, T.edge, 0, ARM, WIDE, 2);
    px(g, WOOD, 0, ARM + 2, WIDE, 3);
    px(g, BANDS[i % BANDS.length]!, 0, ARM + 5, WIDE, 1);
    px(g, T.edge, 0, bottom, WIDE, 2);
    px(g, WOOD, 0, bottom + 2, WIDE, 4);
    px(g, BANDS[i % BANDS.length]!, 3, bottom + 3, WIDE - 6, 2);
    px(g, SHADE, 0, bottom + PLANK - 1, WIDE, 1);
  });
}
