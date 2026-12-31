import type { Piece, PieceDef, Rect } from '../../core/types';
import { HEIGHT, PLAYER_H, PLAYER_W, TILE } from '../../core/constants';
import { overlaps, pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { TUNING } from '../../motion/tuning';
import { launchFor } from '../gadgets/parts';
import { box, param } from '../kit';
import { ease, into, PHASE, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import type { G } from './parts';

type State = { t: number };

const JET = 24;          // px, how wide the stream is
const RISE = 0.25;       // s, it shoots out
const SINK = 0.35;       // s, it sinks back
const BOWL = 14, STEM = 2 * TILE; // px, how deep the bowl is, and how wide the foot below it
const PLAY = 13;         // px, how high it plays while it is quiet. That moves nobody
const RUMBLE = 0.7;      // s, it bubbles up higher and higher before it shoots out
const GRIP = 30;         // per second, how quickly one takes on its speed
const MOST = 5200;       // px/s², and the hardest it pushes: a fall turns round in a tenth of a second

const rest = (p: Piece) => param(p, 'rest', 1.5);
const hold = (p: Piece) => param(p, 'hold', 1.5);
const round = (p: Piece) => rest(p) + RISE + hold(p) + SINK;
const clock = (p: Piece, time: number) => into(time + param(p, 'phase', 0) * round(p), round(p));
/** How far the stream has come out, in px. */
function height(p: Piece, time: number): number {
  const t = clock(p, time) - rest(p), full = tiles(p, 'high', 6);
  if (t <= 0) return 0;
  if (t < RISE) return full * ease(t / RISE);
  return t < RISE + hold(p) ? full : full * (1 - ease((t - RISE - hold(p)) / SINK));
}
/** The stream. What is drawn here is what pushes. */
const jet = (p: Piece, high: number): Rect => {
  const r = pieceRect(p);
  return { x: r.x + r.w / 2 - JET / 2, y: Math.round(r.y - high), w: JET, h: Math.round(high) };
};

const bowl = (p: Piece): Rect => ({ ...pieceRect(p), h: BOWL });
const stem = (p: Piece): Rect => { const r = pieceRect(p); return { x: r.x + r.w / 2 - STEM / 2, y: r.y + BOWL, w: STEM, h: r.h - BOWL }; };

/**
 * A fountain of blue lemonade. Whoever touches the stream in its middle, no
 * matter where, is thrown up with it and flies on from its end. It never pushes
 * sideways, so one steers in it as in any jump. The bowl is a place to wait.
 */
export const soda: PieceDef<State> = {
  type: 'landmark.soda', name: 'Soda fountain', role: 'support', danger: 0.1, home: 'sugar-rush',
  size: { cols: 4, rows: 3 }, minSize: { cols: 4, rows: 2 }, maxSize: { cols: 4, rows: 8 },
  params: [
    { key: 'high', label: 'Stream', min: 2, max: 10, step: 1, default: 6, unit: 'tiles' },
    { key: 'throw', label: 'Throws you on', min: 1, max: 6, step: 0.5, default: 4, unit: 'tiles' },
    { key: 'rest', label: 'Quiet for', min: 0.75, max: 4, step: 0.25, default: 1.5, unit: 's' },
    { key: 'hold', label: 'Spritzes for', min: 0.5, max: 4, step: 0.25, default: 1.5, unit: 's' },
    PHASE,
  ],
  reach: p => { const r = pieceRect(p), high = tiles(p, 'high', 6); return { x: r.x, y: r.y - high, w: r.w, h: r.h + high }; },
  occupies: p => [bowl(p), stem(p), jet(p, tiles(p, 'high', 6))],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece }) => [box(bowl(piece), 'solid'), box(stem(piece), 'solid', { part: 1 })],
  force: ({ piece, state: s }, player) => {
    const j = jet(piece, height(piece, s.t));
    // whoever stands in the bowl has their feet right at the bottom of it
    if (!j.h || !overlaps(j, { x: player.x, y: player.y, w: PLAYER_W, h: PLAYER_H })) return null;
    const missing = player.vy + launchFor(param(piece, 'throw', 4));
    return missing > 0 ? { x: 0, y: -Math.min(MOST, missing * GRIP + TUNING.gravity) } : null;
  },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), t = clock(piece, s.t), high = height(piece, s.t), mid = r.x + r.w / 2, time = view.calm ? 0.4 : view.time;
    const soon = Math.max(0, Math.min(1, (t - rest(piece) + RUMBLE) / RUMBLE));
    // how far it goes
    const end = Math.round(r.y - tiles(piece, 'high', 6));
    if (r.y - high - end > 6) for (const x of [mid - JET / 2, mid + JET / 2 - 4]) { px(g, T.outline, x, end + 1, 4, 2); px(g, T.line, x, end, 4, 2); }
    foot(g, r, view.bottom);
    // it never stops altogether: a small one plays, bubbles up, and then the big one comes
    if (high > PLAY) column(g, jet(piece, high), param(piece, 'throw', 4), time, piece.id);
    else for (let y = 0; y < PLAY; y++) px(g, WATER[(y + Math.floor(time * 30)) % 4 < 2 ? 0 : 2], mid - 2, r.y - y, 4, 1);
    const top = Math.max(high, PLAY + (view.calm ? 0 : soon * (6 + 5 * Math.sin(time * 22))));
    arcs(g, mid, r.y, top, r.w / 2 - 6, time, high > PLAY);
    rim(g, r, time);
  },
};

/** The only cold color on the table, so that it is water at first sight: base, shade, light, foam. */
const WATER = ['#5cc3dc', '#2f8fb5', '#b4ecf2', '#ffffff'] as const;
/** The bowl is made of sugar, with a cherry red edge. */
const SUGAR = ['#fff4ea', '#f0cfcf', '#c98f9c'] as const, CHERRY = ['#d8434f', '#8f2438'] as const;

/** The stream itself: what is drawn here in full is what pushes. */
function column(g: G, j: Rect, high: number, time: number, seed: number): void {
  px(g, T.outline, j.x - 1, j.y + 4, j.w + 2, j.h - 4);
  px(g, WATER[0], j.x, j.y, j.w, j.h);
  ditherRect(g, { x: j.x, y: j.y, w: 6, h: j.h }, WATER[1], 0.55);
  ditherRect(g, { x: j.x + j.w - 6, y: j.y, w: 6, h: j.h }, WATER[1], 0.8);
  // it runs up as fast as it takes you along
  const speed = launchFor(high) * 0.7;
  for (let i = 0; i < j.h / 3; i++) {
    const long = 5 + Math.floor(noise(i, seed) * 14), way = (noise(i, seed + 1) * (j.h + long) + time * speed * (0.8 + noise(i, seed + 2) * 0.4)) % (j.h + long);
    const from = Math.round(j.y + j.h - way), top = Math.max(j.y, from), bottom = Math.min(j.y + j.h, from + long);
    if (bottom > top) px(g, WATER[i % 3 ? 2 : 3], j.x + 3 + Math.floor(noise(i, seed + 3) * (j.w - 7)), top, i % 4 ? 2 : 1, bottom - top);
  }
}

/** Water that has come up falls back on both sides, in bows, into the bowl. */
function arcs(g: G, mid: number, base: number, high: number, wide: number, time: number, big: boolean): void {
  const top = base - high;
  for (const [k, reach] of (big ? [1, 0.72, 0.45] : [0.5]).entries()) for (const side of [-1, 1]) {
    const lift = (big ? 11 : 4) * (1 - k * 0.2), steps = Math.ceil((high + lift) / 2) + 8;
    let before = { x: mid, y: top };
    for (let i = 1; i <= steps; i++) {
      // up a little, over, and down faster and faster
      const u = i / steps, x = mid + side * wide * reach * Math.min(1, u * 1.9) ** 0.75, y = top - lift * Math.sin(Math.min(1, u * 2.6) * Math.PI) + Math.max(0, u - 0.18) ** 2 / 0.6724 * high;
      const gap = into(Math.floor(i - time * 26) + k * 3, 9);
      if (gap < (u < 0.4 ? 9 : 6)) {
        const h = Math.max(2, Math.round(y - before.y) + 1), w = big && k === 0 && u < 0.5 ? 3 : 2;
        px(g, T.outline, x - (side < 0 ? 1 : 0), Math.min(before.y, y), w + 1, h);
        px(g, WATER[gap < 2 ? 3 : k === 1 ? 2 : 0], x, Math.min(before.y, y), w, h);
      }
      before = { x, y };
    }
    // where it falls in
    const splash = Math.floor(time * 12 + k * 5 + side) % 4;
    for (let i = 0; i < 3; i++) px(g, WATER[3], mid + side * wide * reach + (i - 1) * (2 + splash), base - 1 - (i % 2 ? splash : 3 - splash), 1, 2);
  }
  if (!big) return;
  // a crown of foam
  for (let i = -3; i <= 3; i++) {
    const bob = Math.round(1.5 * Math.sin(time * 14 + i * 1.7));
    px(g, T.outline, mid + i * 5 - 4, top - 9 + Math.abs(i) * 2 + bob, 8, 7);
    px(g, i % 2 ? WATER[2] : WATER[3], mid + i * 5 - 3, top - 8 + Math.abs(i) * 2 + bob, 6, 8);
  }
}

/** Foot and bowl. */
function foot(g: G, r: Rect, below = HEIGHT): void {
  // whoever stands in the void stands all the way down in it
  const mid = r.x + r.w / 2, bottom = r.y + r.h >= HEIGHT - TILE ? below : r.y + r.h, tall = bottom - r.y - BOWL, x = mid - STEM / 2;
  px(g, T.outline, x - 1, r.y + BOWL, STEM + 2, tall);
  px(g, SUGAR[0], x, r.y + BOWL, STEM, tall);
  ditherRect(g, { x: x + 10, y: r.y + BOWL, w: STEM - 10, h: tall }, SUGAR[1], 0.5);
  ditherRect(g, { x: x + STEM - 8, y: r.y + BOWL, w: 8, h: tall }, SUGAR[2], 0.6);
  // twisted like a candy cane
  for (let y = r.y + BOWL + 2; y < bottom; y++) for (let a = 0; a < STEM; a++) if ((a + y * 2) % 22 < 6) px(g, CHERRY[a > STEM - 9 ? 1 : 0], x + a, y, 1, 1);
  // the bowl gets narrower towards the foot, but one can hold on to all of its side
  px(g, T.outline, r.x - 1, r.y - 1, r.w + 2, BOWL + 2);
  px(g, SUGAR[0], r.x, r.y, r.w, BOWL);
  ditherRect(g, { x: r.x, y: r.y + 7, w: r.w, h: BOWL - 7 }, SUGAR[1], 0.6);
  ditherRect(g, { x: r.x + r.w * 0.6, y: r.y + 4, w: r.w * 0.4, h: BOWL - 4 }, SUGAR[2], 0.4);
  for (let i = 0; i < r.w / 8; i++) { px(g, CHERRY[0], r.x + i * 8 + 2, r.y + 7, 4, 3); px(g, CHERRY[1], r.x + i * 8 + 3, r.y + 10, 2, 1); }
}
/** Its water is in front of whatever comes out of it, and its edge is what one stands on. */
function rim(g: G, r: Rect, time: number): void {
  px(g, WATER[0], r.x + 4, r.y + 2, r.w - 8, 3);
  for (let i = 0; i < 7; i++) px(g, WATER[3], r.x + 5 + ((i * 9 + Math.floor(time * 5) * (i % 2 ? 1 : 8)) % (r.w - 12)), r.y + 2 + (i % 3), 3, 1);
  px(g, T.edge, r.x, r.y, r.w, 2);
}
