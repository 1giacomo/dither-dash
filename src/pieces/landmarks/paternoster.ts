import type { Collider, Piece, PieceDef, Rect, Vec } from '../../core/types';
import { HEIGHT, STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { param } from '../kit';
import { into, PHASE, PLANK, tiles, TURN, turnOf } from '../platforms/common';
import { arrow, px } from '../platforms/look';
import { disc, ride, type G } from './parts';

type State = { t: number };

const WIDE = 38, ROOM = 30;       // px, a cabin inside, from its floor to its roof
const EVERY = 5 * TILE;           // px from one cabin to the next
const TURNING = 26;               // px, the radius of the wheels up in the attic and down in the cellar

const high = (p: Piece) => tiles(p, 'high', 12);
const shaft = (p: Piece): Rect => { const r = pieceRect(p), h = Math.max(r.h, high(p)); return { x: r.x, y: r.y + r.h - h, w: r.w, h }; };
interface Loop { x: number; top: number; long: number; lap: number }
/** The way of a cabin floor's middle: up one side, over the wheel, and down the other. */
function loop(p: Piece): Loop {
  const s = shaft(p), top = s.y + ROOM + 4 + TURNING, bottom = s.y + s.h - PLANK - TURNING, long = Math.max(TILE, bottom - top);
  return { x: s.x + s.w / 2, top, long, lap: 2 * long + 2 * Math.PI * TURNING };
}
function place({ x, top, long, lap }: Loop, way: number): Vec {
  const s = into(way, lap), bend = Math.PI * TURNING;
  if (s < long) return { x: x - TURNING, y: top + long - s };
  if (s < long + bend) { const a = (s - long) / TURNING; return { x: x - Math.cos(a) * TURNING, y: top - Math.sin(a) * TURNING }; }
  if (s < 2 * long + bend) return { x: x + TURNING, y: top + s - long - bend };
  const a = (s - 2 * long - bend) / TURNING;
  return { x: x + Math.cos(a) * TURNING, y: top + long + Math.sin(a) * TURNING };
}
const count = (l: Loop) => Math.max(2, Math.floor(l.lap / EVERY));
/** Up on the left, or on the right when it turns the other way. */
function cabin(p: Piece, l: Loop, t: number, i: number): Rect {
  const at = place(l, tiles(p, 'speed', 3) * t + (param(p, 'phase', 0) + i) * (l.lap / count(l)));
  return { x: (turnOf(p) > 0 ? at.x : 2 * l.x - at.x) - WIDE / 2, y: at.y, w: WIDE, h: PLANK };
}

/** An elevator without doors that never stops: step in, step out in time. Staying on over the top is allowed here. */
export const paternoster: PieceDef<State> = {
  type: 'landmark.paternoster', name: 'Paternoster', role: 'support', danger: 0.05, home: 'grand-hotel',
  size: { cols: 6, rows: 2 },
  params: [
    { key: 'high', label: 'Goes up', min: 7, max: 23, step: 1, default: 12, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 1.5, max: 6, step: 0.5, default: 3, unit: 'tiles/s' },
    TURN, PHASE,
  ],
  reach: shaft,
  occupies: p => [shaft(p)],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const l = loop(piece);
    return Array.from({ length: count(l) }, (_, i): Collider => ride(cabin(piece, l, s.t, i), cabin(piece, l, s.t - STEP, i), i));
  },
  draw: (g, { piece, state: s }, view) => {
    // the shaft goes on up and down to the edges of the picture when it nearly gets there
    const l = loop(piece), own = shaft(piece), y = own.y <= TILE ? 0 : own.y, end = own.y + own.h;
    const r = { ...own, y, h: (end < HEIGHT - 2 * TILE ? end : Math.max(end, view.bottom ?? HEIGHT)) - y }, turn = (tiles(piece, 'speed', 3) * s.t) / TURNING * turnOf(piece);
    // the dark shaft, its rails, and the wheels
    px(g, T.outline, r.x, r.y, r.w, r.h);
    ditherRect(g, r, T.deep, 0.35);
    for (const x of [r.x, r.x + r.w - 3]) { px(g, T.outline, x, r.y, 3, r.h); px(g, BRASS[1], x + 1, r.y, 1, r.h); }
    for (const x of [-TURNING, TURNING]) { px(g, T.outline, l.x + x - 2, l.top - 30, 4, l.long + 30); px(g, T.line, l.x + x - 1, l.top - 30, 1, l.long + 30); }
    for (const y of [l.top - 14, l.top + l.long - 14]) wheel(g, l.x, y, turn);
    for (let i = 0; i < count(l); i++) drawCabin(g, cabin(piece, l, s.t, i), i + 1);
    // which side goes up
    const up = turnOf(piece) > 0 ? -1 : 1;
    for (const [side, way] of [[up, 'up'], [-up, 'down']] as const) {
      const x = r.x + r.w / 2 + side * TURNING;
      px(g, COLOR.panel, x - 6, r.y + 2, 12, 9);
      arrow(g, way, x + 0.5, r.y + 6.5, COLOR.gold);
    }
  },
};

const BRASS = ['#f2d08a', '#c9973a', '#85602a'] as const, WOOD = ['#a8683a', '#7a4628', '#54301e'] as const;

function wheel(g: G, x: number, y: number, turn: number): void {
  disc(g, T.outline, x, y, 14);
  disc(g, BRASS[2], x, y, 13);
  disc(g, T.outline, x, y, 10);
  for (let i = 0; i < 3; i++) for (let r = -10; r < 11; r++) px(g, BRASS[1], x + Math.cos(turn + (i * Math.PI) / 3) * r - 1, y + Math.sin(turn + (i * Math.PI) / 3) * r - 1, 2, 2);
  disc(g, BRASS[0], x, y, 3);
}

/** Open in front: a lamp, a mirror and its number on the back wall. */
function drawCabin(g: G, r: Rect, number: number): void {
  const x = Math.round(r.x), y = Math.round(r.y), top = y - ROOM;
  px(g, T.outline, x - 1, top - 4, WIDE + 2, ROOM + PLANK + 5);
  px(g, WOOD[2], x + 1, top, WIDE - 2, ROOM);
  for (let i = 4; i < WIDE - 2; i += 6) px(g, WOOD[1], x + i, top + 14, 1, ROOM - 14);
  for (const [side, w] of [[x + 3, 8], [x + WIDE - 11, 8]] as const) ditherRect(g, { x: side, y: top + 1, w, h: 11 }, BRASS[1], 0.3); // light
  px(g, BRASS[0], x + WIDE / 2 - 3, top, 6, 2);
  drawText(g, String(number), x + WIDE / 2, top + 5, BRASS[0], 1, 'center');
  px(g, BRASS[2], x + 1, top + 13, WIDE - 2, 1);
  for (const side of [x, x + WIDE - 2]) { px(g, WOOD[0], side, top, 2, ROOM); px(g, WOOD[1], side + 1, top, 1, ROOM); }
  px(g, WOOD[0], x, top - 3, WIDE, 3);
  px(g, BRASS[2], x, top - 1, WIDE, 1);
  px(g, T.outline, x - 1, y - 1, WIDE + 2, 1);
  px(g, WOOD[0], x, y, WIDE, PLANK);
  px(g, BRASS[1], x, y + 4, WIDE, 2);
  px(g, T.edge, x, y, WIDE, 2);
}
