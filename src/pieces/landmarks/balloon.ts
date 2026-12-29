import type { Piece, PieceDef, Rect } from '../../core/types';
import { TILE } from '../../core/constants';
import { bayer } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, ease, PLANK, plankRect, shifted, tiles } from '../platforms/common';
import { dot, px } from '../platforms/look';
import { picture, ride, rope, slices } from './parts';

/** `high` = px above the ground, `was` = a tick ago, `idle` = seconds since somebody was on board. */
type State = { high: number; was: number; speed: number; idle: number };

const PATIENCE = 0.15;    // s, a small hop doesn't count as leaving
const GAIN = 9 * TILE;    // px/s², it takes its time
const BAG = { w: 46, h: 48, over: 24 }; // the balloon, and how far above the basket it ends
const BASKET = 17;        // px from the deck to the bottom of the basket

const top = (p: Piece) => tiles(p, 'up', 6);
/** The deck when the balloon is this high: the wind takes it sideways on the way. */
const deck = (p: Piece, high: number): Rect => shifted(plankRect(p), tiles(p, 'drift', -2) * ease(high / top(p)), -high);
const whole = (p: Piece, high: number): Rect => {
  const r = deck(p, high), w = Math.max(r.w, BAG.w);
  return { x: r.x + r.w / 2 - w / 2, y: r.y - BAG.over - BAG.h, w, h: BAG.over + BAG.h + BASKET };
};

/** Rises while somebody is on board, drifting with the wind. Left alone it cools down and sinks back. */
export const balloon: PieceDef<State> = {
  type: 'landmark.balloon', name: 'Hot-air balloon', role: 'support', danger: 0.05, home: 'cloud-nine',
  size: { cols: 2, rows: 1 }, maxSize: { cols: 3, rows: 1 },
  params: [
    { key: 'up', label: 'Rises', min: 1, max: 12, step: 1, default: 5, unit: 'tiles' },
    { key: 'drift', label: 'Drifts', min: -8, max: 8, step: 1, default: -2, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 1.5, max: 6, step: 0.5, default: 3, unit: 'tiles/s' },
    { key: 'wait', label: 'Sinks after', min: 0.5, max: 5, step: 0.5, default: 1.5, unit: 's' },
  ],
  reach: p => around(whole(p, 0), whole(p, top(p))),
  occupies: p => slices(top(p) / 24, u => whole(p, u * top(p))),
  create: () => ({ high: 0, was: 0, speed: 0, idle: 99 }),
  step: ({ piece, state: s }, dt) => {
    s.was = s.high;
    s.idle += dt;
    const heading = s.idle < PATIENCE ? 1 : s.idle >= param(piece, 'wait', 1.5) ? -1 : 0;
    const left = heading > 0 ? top(piece) - s.high : heading < 0 ? s.high : 0;
    const wanted = heading * Math.min(tiles(piece, 'speed', 3) * (heading > 0 ? 1 : 0.7), Math.sqrt(2 * GAIN * left));
    s.speed = s.speed < wanted ? Math.min(wanted, s.speed + GAIN * dt) : Math.max(wanted, s.speed - GAIN * dt);
    s.high = Math.max(0, Math.min(top(piece), s.high + s.speed * dt));
  },
  colliders: ({ piece, state: s }) => [ride(deck(piece, s.high), deck(piece, s.was))],
  onContact: ({ state: s }, contact) => { if (contact.side === 'bottom') s.idle = 0; },
  draw: (g, { piece, state: s }, view) => {
    const r = deck(piece, s.high), x = Math.round(r.x + r.w / 2), busy = s.idle < PATIENCE, y = Math.round(r.y);
    // the way it will go
    for (let high = s.high + 14; high <= top(piece); high += 8) { const d = deck(piece, high); dot(g, d.x + d.w / 2, d.y); }
    for (const side of [-1, 1]) {
      rope(g, { x: x + side * (r.w / 2 - 3), y: y }, { x: x + side * 6, y: y - BAG.over });
      rope(g, { x: x + side * (r.w / 2 - 3), y: y }, { x: x + side * 13, y: y - BAG.over - 6 });
    }
    // the burner
    px(g, COLOR.panel, x - 4, y - BAG.over + 1, 8, 3);
    if (busy) {
      const lick = view.calm ? 0 : Math.floor(view.time * 12) % 3;
      px(g, COLOR.gold, x - 3, y - BAG.over - 5 - lick, 6, 6 + lick);
      px(g, COLOR.ink, x - 1, y - BAG.over - 3 - lick, 2, 4 + lick);
    }
    g.drawImage(bag(busy), x - BAG.w / 2 - 1, y - BAG.over - BAG.h - 1);
    // the basket below the deck
    const w = r.w - 6;
    px(g, T.outline, x - w / 2 - 1, y + PLANK, w + 2, BASKET - PLANK);
    for (let row = 0; row < BASKET - PLANK - 1; row++) for (let i = 0; i < w; i += 4) {
      px(g, (row + (i >> 2) * 2) % 4 < 2 ? '#b98549' : '#7c5230', x - w / 2 + i, y + PLANK + row, Math.min(4, w - i), 1);
    }
    // its padded rim is the deck
    px(g, T.outline, r.x - 1, y - 1, r.w + 2, PLANK + 2);
    px(g, '#b98549', r.x, y + 2, r.w, PLANK - 2);
    for (let i = 3; i < r.w; i += 6) px(g, '#7c5230', r.x + i, y + 2, 2, PLANK - 2);
    px(g, T.edge, r.x, y, r.w, 2);
  },
};

const STRIPES = ['#f0a08c', '#fff7e8', '#d9727a', '#fff7e8', '#f0a08c'] as const;
const LOW = ['#b8636b', '#c9b9b4', '#94465a', '#c9b9b4', '#b8636b'] as const;

/** Round on top, narrow at the mouth, in stripes that follow the curve. */
const bag = (lit: boolean) => picture(`balloon ${lit}`, BAG.w + 2, BAG.h + 2, g => {
  const r = BAG.w / 2, half = (y: number): number => {
    const d = (y + 0.5 - r) / r;
    if (y < 0 || y >= BAG.h) return 0;
    return d < 0.3 ? Math.sqrt(Math.max(0, 1 - d * d)) * r : (0.954 - (d - 0.3) * 0.9) * r;
  };
  const inside = (x: number, y: number) => Math.abs(x + 0.5 - r) < half(y);
  g.translate(1, 1);
  for (let y = -1; y <= BAG.h; y++) for (let x = -1; x <= BAG.w; x++) {
    if (!inside(x, y)) {
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx!, y + dy!))) px(g, T.outline, x, y);
      continue;
    }
    const across = (x + 0.5 - r) / half(y), i = Math.max(0, Math.min(4, Math.floor((Math.asin(across) / Math.PI + 0.5) * 5)));
    // lit from the left above, and from inside while the burner is on
    const shade = 0.15 + across * 0.45 + (y / BAG.h) * (lit ? 0.1 : 0.55);
    px(g, shade > bayer(x & 7, y & 7) + 0.25 ? LOW[i]! : STRIPES[i]!, x, y);
  }
});
