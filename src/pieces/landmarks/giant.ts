import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { bayer, ditherRect } from '../../design/dither';
import { drawText } from '../../design/text';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { launchFor } from '../gadgets/parts';
import { box, param } from '../kit';
import { around, ease, into, PHASE, tiles } from '../platforms/common';
import { px, shake } from '../platforms/look';
import { picture, type G } from './parts';

type State = { t: number };

const COL = 8;                          // px, one step of the round belly
const FLANK = 18, FLAT = 26;            // px, the height of its side, and what is always on top of that
const HEAD = { w: 64, h: 76, gap: 8 }, FEET = { w: 40, h: 62, gap: 8 };
const SNEEZE = 5;                       // every fifth breath
const DEEP = 1.15;                      // that one goes deeper
const HOLD = 0.3, OUT = 0.1;            // parts of a breath: holding it, and letting it all out

const length = (p: Piece) => param(p, 'breath', 2.4);
interface Breath { air: number; /** 0…1 while it holds its breath, about to sneeze. */ tickle: number; out: boolean; /** Seconds since the last sneeze. */ since: number }
function breath(p: Piece, time: number): Breath {
  const long = length(p), all = SNEEZE * long, t = into(time + param(p, 'phase', 0) * all, all), i = Math.floor(t / long), u = t / long - i;
  const boom = (SNEEZE - 1 + 0.45 + HOLD) * long, since = into(t - boom, all);
  if (i < SNEEZE - 1) return { air: 0.5 - 0.5 * Math.cos(2 * Math.PI * u), tickle: 0, out: false, since };
  if (u < 0.45) return { air: DEEP * ease(u / 0.45), tickle: 0, out: false, since };
  if (u < 0.45 + HOLD) return { air: DEEP, tickle: (u - 0.45) / HOLD, out: false, since };
  const after = u - 0.45 - HOLD;
  return { air: after < 0.03 ? DEEP : DEEP * (1 - ease((after - 0.03) / OUT)), tickle: 0, out: after < 0.03, since };
}
const round = (u: number) => Math.sin(Math.PI * u) ** 0.6;
/** The belly, in upright strips. */
function strip(p: Piece, i: number, air: number): Rect {
  const r = pieceRect(p), bottom = r.y + r.h, n = r.w / COL, top = bottom - FLANK - (FLAT + tiles(p, 'rise', 4) * air) * round((i + 0.5) / n);
  return { x: r.x + i * COL, y: top, w: COL, h: bottom - top };
}
const strips = (p: Piece) => pieceRect(p).w / COL;
const onLeft = (p: Piece) => param(p, 'head', -1) < 0;
function head(p: Piece): Rect {
  const r = pieceRect(p);
  return { x: onLeft(p) ? r.x - HEAD.gap - HEAD.w : r.x + r.w + HEAD.gap, y: r.y + r.h - HEAD.h, w: HEAD.w, h: HEAD.h };
}
function feet(p: Piece): Rect {
  const r = pieceRect(p);
  return { x: onLeft(p) ? r.x + r.w + FEET.gap : r.x - FEET.gap - FEET.w, y: r.y + r.h - FEET.h, w: FEET.w, h: FEET.h };
}
/** Round enough to look like a head, simple enough to stand on. */
const skull = (h: Rect): Rect[] => [{ x: h.x + 12, y: h.y, w: h.w - 24, h: h.h }, { x: h.x + 4, y: h.y + 6, w: h.w - 8, h: h.h - 6 }, { x: h.x, y: h.y + 16, w: h.w, h: h.h - 24 }];

/** A hill that turns out to be somebody. Every breath lifts you, and every fifth one is a sneeze. */
export const giant: PieceDef<State> = {
  type: 'landmark.giant', name: 'Sleeping giant', role: 'support', danger: 0.1, home: 'do-not-wake',
  size: { cols: 10, rows: 2 }, minSize: { cols: 6, rows: 2 }, maxSize: { cols: 14, rows: 2 },
  params: [
    { key: 'rise', label: 'A breath lifts you', min: 1, max: 6, step: 0.5, default: 4, unit: 'tiles' },
    { key: 'breath', label: 'One breath takes', min: 1.8, max: 5, step: 0.2, default: 2.4, unit: 's' },
    { key: 'sneeze', label: 'A sneeze throws you', min: 3, max: 10, step: 0.5, default: 7, unit: 'tiles' },
    { key: 'head', label: 'Head (-1 = left, 1 = right)', min: -1, max: 1, step: 2, default: -1 },
    PHASE,
  ],
  reach: p => [head(p), feet(p), ...Array.from({ length: strips(p) }, (_, i) => strip(p, i, DEEP))].reduce(around),
  occupies: p => [head(p), feet(p), ...Array.from({ length: strips(p) / 2 }, (_, i) => around(strip(p, i * 2, DEEP), strip(p, i * 2 + 1, DEEP)))],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const now = breath(piece, s.t), was = breath(piece, s.t - STEP), n = strips(piece), out: Collider[] = [];
    const bounce = now.out ? { bounce: launchFor(param(piece, 'sneeze', 7)) } : {};
    for (let i = 0; i < n; i++) { const r = strip(piece, i, now.air); out.push(box(r, 'solid', { part: i, vy: (r.y - strip(piece, i, was.air).y) / STEP, ...bounce })); }
    [...skull(head(piece)), feet(piece)].forEach((r, i) => out.push(box(r, 'solid', { part: n + i })));
    return out;
  },
  draw: (g, { piece, state: s }, view) => {
    const b = breath(piece, s.t), dx = b.tickle ? shake(view, 3) : 0, h = head(piece), f = feet(piece), flip = !onLeft(piece);
    g.drawImage(toes(), f.x - 1, f.y - 1);
    for (let i = 0; i < strips(piece); i++) belly(g, piece, i, b.air);
    buttons(g, piece, b.air);
    g.drawImage(face(b.out || b.since < 0.25 ? 'sneeze' : b.tickle ? 'tickle' : b.since < 1.2 ? 'peek' : b.air > 0.5 ? 'in' : 'asleep', flip), h.x - 5 + dx, h.y - 1);
    if (b.since < 0.5) for (let i = 0; i < 9; i++) { // out it comes
      const far = (view.calm ? 0.5 : b.since) * (50 + i * 14), mid = h.x + h.w / 2;
      px(g, COLOR.ink, mid + ((i * 37) % 30) - 15 + (i % 2 ? 1 : -1) * far * 0.5, h.y - 4 - far * 0.7 + (i % 3) * 5, 2, 2);
    }
    if (b.since < 0.9) drawText(g, 'ACHOO', h.x + h.w / 2, h.y - 24, COLOR.ink, 2, 'center');
    else if (!b.tickle && b.since > 2) for (let i = 0; i < 3; i++) {
      const u = view.calm ? i / 3 : (view.time / 3 + i / 3) % 1;
      drawText(g, 'Z', h.x + h.w / 2 + (flip ? -1 : 1) * (4 + u * 22) + Math.sin(u * 9) * 2, h.y - 10 - u * 32, T.line, u > 0.5 ? 2 : 1);
    }
  },
};

/** Green like a hill. His shirt is what one takes for a meadow. */
const SKIN = ['#a8cf6a', '#6f9f4e', '#477640', '#2c4f36'] as const, SHIRT = ['#5f8fb0', '#44698f', '#304a70', '#213252'] as const;

/** As much of the shirt as one can ever see, from the top of every strip down. Painted once: it only moves. */
const TALLEST = Math.ceil(FLANK + FLAT + 6 * TILE * DEEP) + 1;
const shirt = (n: number) => picture(`giant shirt ${n}`, n * COL, TALLEST, g => {
  for (let i = 0; i < n; i++) {
    const side = Math.abs((i + 0.5) / n - 0.35) * 1.3; // lit from the left above
    for (let row = 0; row < TALLEST; row += 4) {
      const level = Math.min(2.99, side + (row / 90) * 1.9), tone = Math.floor(level), part = { x: i * COL, y: row, w: COL, h: 4 };
      px(g, SHIRT[tone]!, part.x, part.y, part.w, part.h);
      ditherRect(g, part, SHIRT[tone + 1]!, level - tone);
    }
  }
  // stripes that go round with it
  for (let k = 1; k < 5; k++) ditherRect(g, { x: 0, y: 6 + k * 17, w: n * COL, h: 3 }, SHIRT[0], 0.5);
  px(g, T.edge, 0, 0, n * COL, 2);
});
function belly(g: G, p: Piece, i: number, air: number): void {
  const r = strip(p, i, air), y = Math.round(r.y), h = Math.round(r.y + r.h) - y, n = strips(p);
  const beside = (k: number) => (k < 0 || k >= n ? y + h : Math.round(strip(p, k, air).y));
  px(g, T.outline, r.x, y - 1, COL, 1);
  for (const [x, k] of [[r.x - 1, i - 1], [r.x + COL, i + 1]] as const) if (beside(k) > y) px(g, T.outline, x, y - 1, 1, beside(k) - y + 1);
  g.drawImage(shirt(n), i * COL, 0, COL, h, r.x, y, COL, h);
}
function buttons(g: G, p: Piece, air: number): void {
  const n = strips(p);
  for (const u of [0.3, 0.5, 0.7]) {
    const r = strip(p, Math.floor(n * u), air), x = r.x + 1, y = Math.round(r.y) + 9;
    px(g, T.outline, x - 1, y, 7, 5); px(g, T.outline, x, y - 1, 5, 7);
    px(g, '#e9d8a0', x, y, 5, 5);
    px(g, '#8a6f4a', x + 1, y + 2, 1, 1); px(g, '#8a6f4a', x + 3, y + 2, 1, 1);
  }
}

type Mood = 'asleep' | 'in' | 'tickle' | 'sneeze' | 'peek';
/** Seen from the side of his feet, with his nose in the middle. Painted once for every mood. */
const face = (mood: Mood, flip: boolean) => picture(`giant ${mood} ${flip}`, HEAD.w + 10, HEAD.h + 2, g => {
  const at = (x: number, w: number) => (flip ? HEAD.w + 10 - x - w : x);
  const put = (color: string, x: number, y: number, w = 1, h = 1) => px(g, color, at(x, w), y, w, h);
  const dots = (color: string, amount: number, x: number, y: number, w: number, h: number) => ditherRect(g, { x: at(x, w), y, w, h }, color, amount);
  const boxes = skull({ x: 5, y: 1, w: HEAD.w, h: HEAD.h }), inside = (x: number, y: number) => boxes.some(b => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
  for (let y = 0; y < HEAD.h + 2; y++) for (let x = 3; x < HEAD.w + 7; x++) {
    if (!inside(x, y)) { if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a!, y + b!))) put(T.outline, x, y); continue; }
    const level = (x / HEAD.w) * 1.1 + (y / HEAD.h) * 1.7 - 0.2;
    put(!inside(x, y - 2) ? T.edge : SKIN[Math.max(0, Math.min(3, Math.floor(level + bayer(x & 7, y & 7))))]!, x, y);
  }
  // ears, hair like a tuft of grass
  for (const x of [2, HEAD.w + 3]) { put(T.outline, x - 1, 32, 6, 12); put(SKIN[1], x, 33, 4, 10); put(SKIN[2], x + 1, 36, 2, 5); }
  for (let i = 0; i < 9; i++) put(SKIN[2], 20 + i * 4, 4, 2, 5 + (i * 5) % 7);
  const dark = T.outline;
  for (const x of [17, 45]) { // eyes
    put(SKIN[2], x - 1, 21 - (mood === 'tickle' ? 3 : 0), 13, 3);
    if (mood === 'peek' && x === 45) { put(dark, x, 28, 11, 8); put('#f4f0dc', x + 1, 29, 9, 6); put(dark, x + 3, 30, 4, 5); continue; }
    if (mood === 'sneeze') { put(dark, x, 28, 4, 2); put(dark, x + 3, 30, 5, 2); put(dark, x, 32, 4, 2); continue; }
    put(dark, x, 31, 11, 2); put(dark, x - 1, 29, 2, 2); put(dark, x + 10, 29, 2, 2);
    for (let i = 0; i < 3; i++) put(dark, x + 2 + i * 3, 33, 1, 2);
  }
  put(dark, 28, 33, 18, 15); put(SKIN[0], 29, 32, 16, 14); put(SKIN[1], 33, 38, 12, 8); // the nose
  for (const x of [32, 39]) put(dark, x, 42, 3, mood === 'tickle' ? 4 : 2);
  const [w, h] = mood === 'sneeze' ? [26, 14] : mood === 'tickle' ? [14, 11] : mood === 'in' ? [12, 6] : [16, 3];
  put(dark, 37 - w / 2, 54, w, h);
  if (h > 8) { put('#8a4a5a', 39 - w / 2, 54 + h - 4, w - 4, 3); put('#f4f0dc', 40 - w / 2, 54, 5, 3); }
  dots('#d99a7a', 0.4, 12, 44, 9, 6);
  dots('#d99a7a', 0.4, 53, 44, 9, 6);
});

/** Two soles, straight up. */
const toes = () => picture('giant feet', FEET.w + 2, FEET.h + 2, g => {
  px(g, T.outline, 0, 0, FEET.w + 2, FEET.h + 2);
  for (const x of [1, 21]) {
    px(g, SKIN[1], x, 1, 20, FEET.h);
    ditherRect(g, { x: x + 10, y: 1, w: 10, h: FEET.h }, SKIN[2], 0.5);
    ditherRect(g, { x, y: 40, w: 20, h: FEET.h - 40 }, SKIN[2], 0.6);
    for (let i = 0; i < 4; i++) { px(g, SKIN[0], x + 1 + i * 5, 4, 3, 5); px(g, T.outline, x + 4 + i * 5, 3, 1, 7); }
    ditherRect(g, { x: x + 4, y: 18, w: 12, h: 14 }, '#d99a7a', 0.3);
    px(g, SHIRT[1], x, FEET.h - 12, 20, 13);
    px(g, SHIRT[0], x, FEET.h - 12, 20, 2);
  }
  px(g, T.outline, 20, 4, 1, FEET.h - 3);
  px(g, T.edge, 1, 1, FEET.w, 2);
});
