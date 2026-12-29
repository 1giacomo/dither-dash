import type { Piece, PieceDef, Rect } from '../../core/types';
import { STEP, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, ease, into, PLANK, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import { picture, ride, type G } from './parts';

type State = { t: number };

const AWAY = 0.5; // s without a train

/**
 * How a round goes. Distances count from the last stop, which is where the
 * piece's tiles are, back along the way the train came.
 */
function plan(p: Piece) {
  const wide = p.cols * TILE, between = tiles(p, 'between', 16), before = tiles(p, 'before', 4), after = tiles(p, 'after', 1);
  const speed = tiles(p, 'speed', 7), stay = param(p, 'stay', 1.5);
  // from out of sight to the first stop, on to the last one, and out of sight again
  const come = before + wide, go = after + wide;
  return { wide, between, before, after, come, go, stay, times: [stay, between / speed, stay, (1.3 * go) / speed, AWAY, (1.3 * come) / speed] as const };
}
/** px before the last stop at a moment, or null while there is no train. */
function where(p: Piece, time: number): number | null {
  const { between, come, go, times } = plan(p);
  let t = into(time, times.reduce((a, b) => a + b, 0));
  for (let phase = 0; phase < times.length; phase++) {
    const long = times[phase]!, u = t / long;
    if (t >= long) { t -= long; continue; }
    if (phase === 0) return between;
    if (phase === 1) return between * (1 - ease(u));
    if (phase === 2) return 0;
    if (phase === 3) return -go * u * u;
    if (phase === 4) return null;
    return between + come * (1 - u) ** 2;
  }
  return null;
}
const heading = (p: Piece): 1 | -1 => (param(p, 'way', -1) < 0 ? -1 : 1);

/** The track, from one tunnel to the other. */
function track(p: Piece): Rect {
  const r = pieceRect(p), { between, before, after } = plan(p), back = between + before;
  return heading(p) < 0 ? { x: r.x - after, y: r.y, w: r.w + after + back, h: r.h } : { x: r.x - back, y: r.y, w: r.w + after + back, h: r.h };
}
function roof(p: Piece, away: number): Rect | null {
  const r = pieceRect(p), all = track(p), x = r.x - heading(p) * away;
  const left = Math.max(all.x, x), right = Math.min(all.x + all.w, x + r.w);
  return right - left > 2 ? { x: left, y: r.y, w: right - left, h: PLANK } : null;
}

/**
 * Comes out of one tunnel, stops twice and leaves by the other one. It runs
 * behind the platform, so it hurts nobody, but its roof holds whoever jumps on.
 */
export const train: PieceDef<State> = {
  type: 'landmark.train', name: 'Metro train', role: 'support', danger: 0.05, home: 'metro',
  size: { cols: 8, rows: 3 }, minSize: { cols: 5, rows: 3 }, maxSize: { cols: 12, rows: 3 },
  params: [
    { key: 'way', label: 'Direction (-1 left, 1 right)', min: -1, max: 1, step: 2, default: -1 },
    { key: 'between', label: 'Between the stops', min: 4, max: 24, step: 1, default: 12, unit: 'tiles' },
    { key: 'before', label: 'Tunnel to the first stop', min: 0, max: 12, step: 1, default: 2, unit: 'tiles' },
    { key: 'after', label: 'Last stop to the tunnel', min: 0, max: 12, step: 1, default: 2, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 3, max: 12, step: 0.5, default: 7, unit: 'tiles/s' },
    { key: 'stay', label: 'Waits', min: 0.5, max: 4, step: 0.25, default: 1.5, unit: 's' },
  ],
  reach: p => around({ ...track(p), h: PLANK }, pieceRect(p)),
  occupies: p => [pieceRect(p), { ...track(p), h: PLANK }],
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const away = where(piece, s.t), was = where(piece, s.t - STEP), now = away === null ? null : roof(piece, away);
    if (!now || away === null) return [];
    // its ends are cut off by the tunnel, so its speed cannot be read from them
    const vx = was === null ? 0 : (-heading(piece) * (away - was)) / STEP;
    return [{ ...ride(now, now), vx }];
  },
  draw: (g, { piece, state: s }, view) => {
    const all = track(piece), dir = heading(piece), y = all.y + all.h, { times } = plan(piece);
    // rails, and a tunnel at each end
    px(g, T.outline, all.x, y - 2, all.w, 2);
    px(g, T.line, all.x, y - 2, all.w, 1);
    const away = where(piece, s.t);
    if (away === null) return;
    const x = Math.round(pieceRect(piece).x - dir * away), w = piece.cols * TILE;
    const t = into(s.t, times.reduce((a, b) => a + b, 0)), standing = t < times[0] ? t : t - times[0] - times[1];
    // the doors take a moment, and close before it leaves
    const open = standing >= 0 && standing < times[0] ? Math.max(0, Math.min(1, Math.min(standing * 4, (times[0] - standing - 0.2) * 4))) : 0;
    g.save();
    g.beginPath();
    g.rect(all.x, all.y - 2, all.w, all.h + 2);
    g.clip();
    // light on the wall ahead of it
    for (let i = 0; i < 4; i++) ditherRect(g, { x: dir > 0 ? x + w + i * 14 : x - (i + 1) * 14, y: all.y + 16 - i * 2, w: 14, h: 18 + i * 4 }, '#f2dfa6', 0.34 - i * 0.08);
    const rattle = view.calm || Math.abs((where(piece, s.t - STEP) ?? away) - away) < 1 ? 0 : Math.floor(view.time * 14) % 2;
    g.drawImage(cars(w, all.h, dir), x - 1, all.y - 1);
    doors(w).forEach(at => {
      const gap = Math.round(open * 6);
      px(g, T.outline, x + at, all.y + 12, 16, all.h - 21);
      if (gap) px(g, '#f2dfa6', x + at + 8 - gap, all.y + 13, gap * 2, all.h - 23);
      for (const side of [0, 1]) {
        const left = side ? x + at + 8 + gap : x + at + 1, wide = 7 - gap;
        if (wide <= 0) continue;
        px(g, T.mid, left, all.y + 13, wide, all.h - 23);
        px(g, T.deep, left + 1, all.y + 16, Math.max(0, wide - 2), 10);
      }
    });
    for (let i = 10; i < w - 12; i += i % 44 === 10 ? 12 : 32) { // wheels
      px(g, T.outline, x + i - 1, y - 9 + rattle, 10, 8);
      px(g, T.dark, x + i, y - 8 + rattle, 8, 6);
      px(g, T.light, x + i + 3, y - 6 + rattle, 2, 2);
    }
    const front = dir > 0 ? x + w - 4 : x;
    px(g, COLOR.gold, front, all.y + 26, 4, 4);
    px(g, COLOR.ink, front + 1, all.y + 27, 2, 2);
    g.restore();
  },
};

const doors = (w: number): number[] => Array.from({ length: Math.max(1, Math.floor((w - 30) / 48)) }, (_, i) => 26 + i * 48);

const cars = (w: number, h: number, dir: number) => picture(`train ${w} ${h} ${dir}`, w + 2, h + 2, (g: G) => {
  g.translate(1, 1);
  px(g, T.outline, -1, -1, w + 2, h - 6);
  px(g, T.edge, 0, 0, w, 2);
  px(g, T.light, 0, 2, w, 5);
  px(g, T.mid, 0, 7, w, h - 15);
  ditherRect(g, { x: 0, y: 7, w, h: 6 }, T.light, 0.5);
  ditherRect(g, { x: 0, y: h - 18, w, h: 8 }, T.dark, 0.5);
  px(g, '#c4742e', 0, 29, w, 4);
  px(g, T.dark, 0, h - 9, w, 1);
  // windows between the doors, with light inside and somebody on the way home
  const at = doors(w);
  for (let x = 4, i = 0; x < w - 12; x += 1) {
    const door = at.find(d => x + 17 > d - 2 && x < d + 18);
    if (door !== undefined) { x = door + 19; continue; }
    if (x + 17 > w - 3) break;
    px(g, T.outline, x - 1, 11, 18, 16);
    px(g, '#f2dfa6', x, 12, 16, 14);
    ditherRect(g, { x, y: 12, w: 16, h: 14 }, '#c4742e', 0.2);
    if (i % 3 !== 1) { px(g, T.deep, x + 5 + (i % 2) * 3, 17, 5, 5); px(g, T.deep, x + 3 + (i % 2) * 3, 22, 9, 4); }
    i++;
    x += 20;
  }
  const front = dir > 0 ? w - 1 : 0;
  px(g, T.outline, front, 6, 1, h - 15);
  px(g, T.outline, w / 2 - 14, 2, 28, 8);
  drawText(g, 'LAST', w / 2, 3, COLOR.gold, 1, 'center');
});
