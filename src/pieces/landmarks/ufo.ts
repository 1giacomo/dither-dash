import type { Piece, PieceDef, Rect } from '../../core/types';
import { PLAYER_H, PLAYER_W, STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { TUNING } from '../../motion/tuning';
import { param } from '../kit';
import { around, ease, into, PHASE, PLANK, tiles } from '../platforms/common';
import { px } from '../platforms/look';
import { ride, slices, type G } from './parts';

type State = { t: number };

const HULL = 16;          // px, from the top of the dome to the opening of the beam
const DOME = 20;          // px wide
const WAIT = 1.5;         // s at each end
const BEAM = 32;          // px wide
const LIFT = 95;          // px/s, how fast it pulls you up
const CATCH = 12;         // how eagerly you take on its speed, per second

const across = (p: Piece) => tiles(p, 'across', 10);
const trip = (p: Piece) => Math.max(0.5, Math.abs(across(p)) / tiles(p, 'speed', 4));
/** px from home. */
function away(p: Piece, time: number): number {
  const long = trip(p), round = 2 * (long + WAIT), t = into(time + param(p, 'phase', 0) * round, round);
  const u = t < WAIT ? 0 : t < WAIT + long ? ease((t - WAIT) / long) : t < 2 * WAIT + long ? 1 : 1 - ease((t - 2 * WAIT - long) / long);
  return across(p) * u;
}
const body = (p: Piece, off: number): Rect => { const r = pieceRect(p); return { x: r.x + off, y: r.y, w: r.w, h: HULL }; };
const beam = (p: Piece, off: number): Rect => {
  const r = body(p, off);
  return { x: r.x + r.w / 2 - BEAM / 2, y: r.y + HULL, w: BEAM, h: tiles(p, 'beam', 6) };
};

/** Beams up whoever steps under it, through the hull and onto its deck, and flies on. */
export const ufo: PieceDef<State> = {
  type: 'landmark.ufo', name: 'Flying saucer', role: 'support', danger: 0.1, home: 'last-fragments',
  size: { cols: 3, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  params: [
    { key: 'across', label: 'Flies', min: -24, max: 24, step: 1, default: 8, unit: 'tiles' },
    { key: 'speed', label: 'Speed', min: 1.5, max: 7, step: 0.5, default: 4, unit: 'tiles/s' },
    { key: 'beam', label: 'Beam', min: 3, max: 12, step: 1, default: 5, unit: 'tiles' },
    PHASE,
  ],
  reach: p => [body(p, across(p)), beam(p, 0), beam(p, across(p))].reduce(around, body(p, 0)),
  occupies: p => slices(Math.abs(across(p)) / 48, u => body(p, across(p) * u)), // things may stand in the beam
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => {
    const now = body(piece, away(piece, s.t)), was = body(piece, away(piece, s.t - STEP));
    const rim = (r: Rect): Rect => ({ x: r.x, y: r.y + 6, w: r.w, h: PLANK }), dome = (r: Rect): Rect => ({ x: r.x + (r.w - DOME) / 2, y: r.y, w: DOME, h: PLANK });
    return [ride(rim(now), rim(was)), ride(dome(now), dome(was), 1)];
  },
  force: ({ piece, state: s }, player) => {
    const off = away(piece, s.t), b = beam(piece, off), x = player.x + PLAYER_W / 2, feet = player.y + PLAYER_H;
    // whoever stands on the deck has arrived
    if (player.groundPiece === piece.id || x < b.x || x > b.x + b.w || feet < b.y - HULL || player.y > b.y + b.h - 4) return null;
    const pull = TUNING.gravity * (player.vy > 0 ? TUNING.fallGravity : Math.abs(player.vy) < TUNING.hang && player.jumpHeld ? TUNING.hangGravity : 1);
    const up = Math.max(-2600, Math.min(0, (-LIFT - player.vy) * CATCH - pull));
    // sideways it carries you along, and towards the middle
    const flies = (off - away(piece, s.t - STEP)) / STEP, aside = flies + (b.x + b.w / 2 - x) * 5;
    return { x: aside / TUNING.windTime, y: up };
  },
  draw: (g, { piece, state: s }, view) => {
    const off = away(piece, s.t), r = body(piece, off), b = beam(piece, off), mid = Math.round(r.x + r.w / 2), y = Math.round(r.y);
    light(g, b, mid, view.calm ? 0 : view.time);
    // the hull: a disc with a dome, lamps that run around it
    const half = Math.round(r.w / 2);
    disk(g, mid, y, half, 1, () => T.outline);
    px(g, T.outline, mid - DOME / 2 - 1, y - 1, DOME + 2, 8);
    px(g, '#2f7f86', mid - DOME / 2, y + 2, DOME, 5);
    ditherRect(g, { x: mid - DOME / 2, y: y + 2, w: DOME, h: 5 }, '#8fe3d6', 0.4);
    px(g, '#5fae5a', mid - 3, y + 3, 6, 4); // somebody is in there
    px(g, T.outline, mid - 2, y + 4, 1, 2);
    px(g, T.outline, mid + 1, y + 4, 1, 2);
    px(g, T.edge, mid - DOME / 2, y, DOME, 2);
    disk(g, mid, y, half, 0, dy => (dy < 8 ? T.edge : dy < 11 ? T.light : dy < 13 ? T.mid : T.dark));
    const run = view.calm ? 0 : Math.floor(view.time * 6);
    for (let i = 0; i < 6; i++) px(g, (i + run) % 3 ? T.deep : COLOR.gold, mid - half + 5 + i * ((r.w - 12) / 5), y + 10, 2, 2);
    px(g, '#c6ffe9', mid - 7, y + HULL - 1, 14, 1);
  },
};

function disk(g: G, mid: number, y: number, half: number, grow: number, color: (dy: number) => string): void {
  for (let dy = 6 - grow; dy < HULL + grow; dy++) {
    const w = Math.round(half * (dy < 9 ? 1 : 1 - ((dy - 9) / (HULL - 8)) ** 2 * 0.62)) + grow;
    px(g, color(dy), mid - w, y + dy, w * 2, 1);
  }
}

/** Wider at the bottom, thinner too, with sparks that show which way it pulls. */
function light(g: G, b: Rect, mid: number, time: number): void {
  const steps = Math.ceil(b.h / 8);
  for (let i = 0; i < steps; i++) {
    const w = 14 + ((BEAM + 4 - 14) * (i + 1)) / steps, h = Math.min(8, b.h - i * 8);
    ditherRect(g, { x: mid - Math.round(w / 2), y: Math.round(b.y) + i * 8, w: Math.round(w), h }, '#7ff0cf', 0.34 - (i / steps) * 0.2);
  }
  for (let i = 0; i < 9; i++) {
    const up = (time * (0.7 + noise(i, 1) * 0.5) + noise(i, 2)) % 1, w = 12 + (BEAM - 12) * (1 - up);
    px(g, '#c6ffe9', mid + (noise(i, 3) - 0.5) * w, b.y + (1 - up) * (b.h - 5), 1, 4);
  }
}
