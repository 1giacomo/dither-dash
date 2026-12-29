import type { Piece, PieceDef, Rect } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { launchFor } from '../gadgets/parts';
import { box, param } from '../kit';
import { PLANK, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import { picture, type G } from './parts';

/** Seconds since somebody bounced on it. */
type State = { rest: number };

const WEAK = 2.5;     // tiles, how high a dark one still throws
const LONG = 20;      // s, after which nothing changes any more
const HIGH = 20;      // px, the cap

const full = (p: Piece) => param(p, 'back', 1.8);
const glowing = (p: Piece, s: State) => s.rest >= full(p);
const top = (p: Piece): Rect => { const r = pieceRect(p); return { x: r.x + 3, y: r.y, w: r.w - 6, h: PLANK }; };

/** Throws you high while it glows. That takes its light away for a while, so don't hop on the same one twice. */
export const glowcap: PieceDef<State> = {
  type: 'landmark.glowcap', name: 'Glow cap', role: 'support', danger: 0, home: 'glow-caps',
  size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 5, rows: 1 },
  params: [
    { key: 'power', label: 'Throws you', min: 3, max: 10, step: 0.5, default: 6.5, unit: 'tiles' },
    { key: 'back', label: 'Glows again after', min: 0.5, max: 5, step: 0.1, default: 1.8, unit: 's' },
    { key: 'stem', label: 'Stalk', min: 0, max: 12, step: 1, default: 2, unit: 'tiles' },
  ],
  reach: p => ({ ...pieceRect(p), h: HIGH }),
  create: () => ({ rest: LONG }),
  step: ({ state: s }, dt) => { s.rest = Math.min(LONG, s.rest + dt); },
  colliders: ({ piece, state: s }) => [box(top(piece), 'oneway', { bounce: launchFor(glowing(piece, s) ? param(piece, 'power', 6.5) : WEAK) })],
  onContact: ({ state: s }, contact) => { if (contact.side === 'bottom') s.rest = 0; },
  draw: (g, { piece, state: s }, view) => {
    const r = pieceRect(piece), mid = r.x + r.w / 2, lit = glowing(piece, s), charge = Math.min(1, s.rest / full(piece));
    // squashed right after a bounce
    const squash = s.rest < 0.5 ? Math.round((view.calm ? 3 * (1 - s.rest * 2) : 5 * Math.exp(-7 * s.rest) * Math.cos(s.rest * 26))) : 0;
    if (lit) {
      const beat = view.calm ? 1 : Math.floor(1.5 + 1.49 * Math.sin(view.time * 2 + piece.id));
      g.drawImage(halo(r.w, beat), Math.round(mid) - r.w, r.y + HIGH / 2 - 34);
      if (!view.calm) for (let i = 0; i < 5; i++) { // spores
        const up = (view.time * 0.35 + noise(i, piece.id)) % 1;
        px(g, GLOW[2], r.x + noise(i, piece.id + 3) * r.w + Math.sin(view.time * 2 + i) * 3, r.y - up * 34, 1, 1);
      }
    }
    stalk(g, mid, r.y + HIGH - 4, r.y + 10 + tiles(piece, 'stem', 2), piece.id);
    g.drawImage(cap(r.w, lit ? 3 : Math.floor(charge * 3)), r.x - 1, r.y - 1 + squash);
    // the line one bounces from
    px(g, T.edge, top(piece).x, r.y + squash, top(piece).w, 2);
  },
};

const GLOW = ['#d98f3c', '#f6d58c', '#fff6cf'] as const;
const SKIN = ['#4a2a45', '#6e3658', '#a34d72', '#d0708c'] as const;

/** The light around it, in three sizes to breathe with. */
const halo = (w: number, beat: number) => picture(`halo ${w} ${beat}`, w * 2, 68, g => {
  for (let y = 0; y < 68; y++) for (let x = 0; x < w * 2; x++) {
    const far = Math.hypot((x + 0.5 - w) / w, (y + 0.5 - 34) / 34) / (0.86 + beat * 0.07);
    if (far < 1 && 0.42 * (1 - far) ** 1.2 > bayer(x & 7, y & 7)) px(g, GLOW[1], x, y);
  }
});

/** A flat dome with spots. `light` 0…3: its spots fill with light again one by one. */
const cap = (w: number, light: number) => picture(`cap ${w} ${light}`, w + 2, HIGH + 2, g => {
  const inside = (x: number, y: number): boolean => {
    if (x < 0 || x >= w || y < 0 || y >= HIGH) return false;
    const dx = Math.abs(x + 0.5 - w / 2) / (w / 2);
    // round at the shoulders, a little hollow below
    return y >= Math.max(0, (dx - 0.8) * 5) ** 2 * 11 && y < HIGH - 5 + dx * 4 - (dx > 0.93 ? 3 : 0);
  };
  const spots = [[0.2, 9, 4], [0.5, 7, 5], [0.8, 9, 4], [0.36, 13, 2], [0.65, 13, 2]] as const;
  g.translate(1, 1);
  for (let y = -1; y <= HIGH; y++) for (let x = -1; x <= w; x++) {
    if (!inside(x, y)) {
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx!, y + dy!))) px(g, T.outline, x, y);
      continue;
    }
    const spot = spots.findIndex(([at, sy, r]) => ((x - at * w) / r) ** 2 + ((y - sy) / (r * 0.7)) ** 2 < 1);
    const on = light === 3 || (spot >= 0 && spot < light * 2 - 1);
    const lit = 3 - (y / HIGH) * 2.4 + (light === 3 ? 0.5 : -0.5);
    if (spot >= 0) px(g, on ? (light === 3 ? GLOW[2] : GLOW[1]) : SKIN[0], x, y);
    else px(g, y > HIGH - 8 && !inside(x, y + 3) ? (light === 3 ? GLOW[0] : SKIN[0]) : SKIN[Math.max(0, Math.min(3, Math.floor(lit + bayer(x & 7, y & 7))))]!, x, y);
  }
});

/** It bends a little on its way down, and the light above it shines on its upper end. */
function stalk(g: G, x: number, from: number, to: number, seed: number): void {
  const lean = (noise(seed, 8) - 0.5) * 10;
  for (let y = Math.round(from); y < to; y++) {
    const u = (y - from) / Math.max(1, to - from), left = Math.round(x + Math.sin(u * 2.4) * lean) - 4;
    px(g, T.outline, left - 1, y, 10, 1);
    px(g, y - from < 6 ? T.light : T.mid, left, y, 3, 1);
    px(g, T.dark, left + 3, y, 5, 1);
    if (y % 9 === 0) px(g, T.deep, left + 1, y, 5, 1);
  }
}
