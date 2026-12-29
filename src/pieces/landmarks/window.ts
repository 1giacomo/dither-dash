import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, param } from '../kit';
import { around, ease, into, PLANK, tiles } from '../platforms/common';
import { corners, px } from '../platforms/look';
import { ride, slices, stamp, type G } from './parts';

type State = { t: number };

const TALL = 28;       // px, the window with its title bar
const GONE = 0.8;      // s between closing up there and opening again down here
const WARN = 0.6;      // s, a copy flickers before it goes

const across = (p: Piece) => tiles(p, 'across', 8);
const up = (p: Piece) => tiles(p, 'up', 5);
const copies = (p: Piece) => Math.round(param(p, 'copies', 8));
const rest = (p: Piece) => param(p, 'rest', 1.25);
const stay = (p: Piece) => param(p, 'stay', 3);
const drag = (p: Piece) => Math.max(0.5, Math.hypot(across(p), up(p)) / tiles(p, 'speed', 5.5));
const round = (p: Piece) => rest(p) + drag(p) + stay(p) + GONE;

const at = (p: Piece, u: number): Rect => { const r = pieceRect(p); return { x: r.x + across(p) * u, y: r.y - up(p) * u, w: r.w, h: PLANK }; };
const whole = (p: Piece, u: number): Rect => ({ ...at(p, u), h: TALL });
const way = (p: Piece, t: number) => Math.max(0, Math.min(1, (t - rest(p)) / drag(p)));
/** Seconds until copy `i` disappears. Null while it is not there. */
function left(p: Piece, t: number, i: number): number | null {
  const since = t - rest(p) - (i / copies(p)) * drag(p);
  return since >= 0 && since < stay(p) ? stay(p) - since : null;
}
const open = (p: Piece, t: number) => t < round(p) - GONE;

/** Somebody drags a window across a computer that hangs, so it leaves copies of itself behind. For a while these are stairs. */
export const windows: PieceDef<State> = {
  type: 'landmark.window', name: 'Window that hangs', role: 'support', danger: 0.1, home: 'not-responding',
  size: { cols: 3, rows: 2 }, maxSize: { cols: 5, rows: 2 },
  params: [
    { key: 'across', label: 'Dragged across', min: -20, max: 20, step: 1, default: 8, unit: 'tiles' },
    { key: 'up', label: 'Dragged up', min: -10, max: 12, step: 1, default: 5, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 2, max: 8, step: 0.5, default: 5.5, unit: 'tiles/s' },
    { key: 'copies', label: 'Copies', min: 1, max: 12, step: 1, default: 8 },
    { key: 'stay', label: 'A copy stays for', min: 1, max: 6, step: 0.25, default: 3, unit: 's' },
    { key: 'rest', label: 'Waits for', min: 0.5, max: 4, step: 0.25, default: 1.25, unit: 's' },
  ],
  reach: p => around(whole(p, 0), whole(p, 1)),
  occupies: p => slices(copies(p), u => whole(p, u)),
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const t = into(s.t, round(piece)), out: Collider[] = [];
    if (open(piece, t)) out.push(ride(at(piece, way(piece, t)), at(piece, way(piece, Math.max(0, t - STEP)))));
    for (let i = 0; i < copies(piece); i++) if (left(piece, t, i) !== null) out.push(box(at(piece, i / copies(piece)), 'oneway', { part: i + 1 }));
    return out;
  },
  draw: (g, { piece, state: s }, view) => {
    const t = into(s.t, round(piece)), u = way(piece, t), moving = u > 0 && u < 1, hangs = u >= 1;
    corners(g, whole(piece, 1));
    if (!open(piece, t)) corners(g, whole(piece, 0));
    for (let i = 0; i < copies(piece); i++) {
      const time = left(piece, t, i);
      if (time !== null) drawWindow(g, at(piece, i / copies(piece)), time < WARN && (view.calm || Math.floor(view.time * 10) % 2 === 0) ? 'going' : 'copy');
    }
    if (open(piece, t)) drawWindow(g, at(piece, u), t > round(piece) - GONE - WARN && (view.calm || Math.floor(view.time * 10) % 2 === 0) ? 'going' : hangs ? 'hangs' : 'fine');
    // the pointer comes, grabs the title bar, and waits up there until it gives up
    const from = at(piece, 1), to = at(piece, 0), back = ease((t - (round(piece) - GONE)) / GONE);
    const r = open(piece, t) ? at(piece, u) : { ...from, x: from.x + (to.x - from.x) * back, y: from.y + (to.y - from.y) * back };
    const off = open(piece, t) ? Math.max(0, 1 - t / (rest(piece) * 0.7)) : 1, x = Math.round(r.x + r.w - 15 + off * 16), y = Math.round(r.y + 3 - off * 18);
    stamp(g, POINTER, x, y, { '#': '#14142a', '.': '#ffffff' }, 2);
    if (moving || hangs) stamp(g, GLASS[view.calm ? 0 : Math.floor(view.time * 2) % 2]!, x + 20, y + 14, { '#': '#14142a', '.': '#ffffff', o: COLOR.gold }, 2);
  },
};

const POINTER = ['#       ', '##      ', '#.#     ', '#..#    ', '#...#   ', '#....#  ', '#.....# ', '#...####', '#.#..#  ', '## #..# ', '#   ##  '];
const GLASS = [
  ['#######', ' #...# ', ' #ooo# ', '  #o#  ', ' #.o.# ', ' #...# ', '#######'],
  ['#######', ' #...# ', ' #...# ', '  #o#  ', ' #.o.# ', ' #ooo# ', '#######'],
];

const GREY = ['#ffffff', '#c6c6d2', '#8d8d9e', '#5c5c70'] as const, BLUE = '#2b4fd0', PALE = '#8fa4d8';

function drawWindow(g: G, r: Rect, mood: 'fine' | 'copy' | 'hangs' | 'going'): void {
  const x = Math.round(r.x), y = Math.round(r.y), w = r.w;
  px(g, T.outline, x - 1, y - 1, w + 2, TALL + 2);
  px(g, GREY[1], x, y, w, TALL);
  px(g, GREY[0], x, y, 1, TALL);
  px(g, GREY[2], x + w - 1, y + 2, 1, TALL - 2);
  px(g, GREY[2], x, y + TALL - 1, w, 1);
  px(g, mood === 'fine' ? BLUE : PALE, x + 2, y + 3, w - 4, 6);
  px(g, GREY[0], x + 4, y + 5, 14, 2);
  for (const dx of [8, 16]) { px(g, GREY[1], x + w - dx - 1, y + 4, 5, 4); px(g, GREY[3], x + w - dx, y + 5, 3, 2); }
  // what it was about
  px(g, GREY[0], x + 3, y + 11, w - 6, TALL - 14);
  px(g, GREY[2], x + 3, y + 11, w - 6, 1);
  for (let i = 0; i < 3; i++) px(g, GREY[2], x + 6, y + 14 + i * 4, [w - 14, w - 22, w - 18][i]!, 1);
  if (mood === 'hangs') ditherRect(g, { x: x + 1, y: y + 9, w: w - 2, h: TALL - 10 }, GREY[0], 0.5);
  if (mood === 'copy') ditherRect(g, { x: x + 1, y: y + 3, w: w - 2, h: TALL - 4 }, GREY[1], 0.4);
  if (mood !== 'going') return px(g, T.edge, x, y, w, 2);
  for (let i = 0; i < w; i += 4) px(g, (i >> 2) % 2 ? COLOR.night : COLOR.ink, x + i, y, 4, 2);
}
