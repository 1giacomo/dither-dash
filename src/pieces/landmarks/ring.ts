import type { Piece, PieceDef, Rect, Vec } from '../../core/types';
import { STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { bayer } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { param } from '../kit';
import { around, into, PLANK, tiles, TURN, turnOf } from '../platforms/common';
import { px } from '../platforms/look';
import { middle, picture, ride, type G } from './parts';

type State = { t: number };

const PLANET = 60;                // px, its radius
const FLAT = 4.4;                 // the ring is this much wider than deep
const LEAN = 0.24;                // and leans up to the right
const ROCK = { w: 40, h: 12 };
const EDGE = 0.1;                 // sine: nearer to the turning points nothing holds
const WARN = 0.7;                 // s of blinking before a rock goes behind the planet

const wide = (p: Piece) => tiles(p, 'wide', 9);
const count = (p: Piece) => Math.round(param(p, 'rocks', 6));
const lap = (p: Piece) => param(p, 'lap', 12);
/** A point of the ring. Angles from 0 to π are in front of the planet, π is on the left. */
function point(p: Piece, a: number): Vec {
  const c = middle(pieceRect(p)), x = Math.cos(a) * wide(p);
  return { x: c.x + x, y: c.y + (Math.sin(a) * wide(p)) / FLAT - x * LEAN };
}
const angle = (p: Piece, t: number, i: number): number => into(Math.PI * 0.85 - turnOf(p) * (t / lap(p) * 2 * Math.PI) + (i / count(p)) * 2 * Math.PI, 2 * Math.PI);
const rock = (p: Piece, a: number): Rect => { const c = point(p, a); return { x: c.x - ROCK.w / 2, y: c.y, w: ROCK.w, h: PLANK }; };
const inFront = (a: number) => Math.sin(a) > EDGE;
/** Seconds until it goes behind the planet. */
function left(p: Piece, a: number): number {
  const end = Math.asin(EDGE), way = turnOf(p) > 0 ? a - end : Math.PI - end - a;
  return (way / (2 * Math.PI)) * lap(p);
}

/** The front half of their way, in pieces. One px more all around, because it bends between two of them. */
const arcs = (p: Piece): Rect[] => Array.from({ length: 10 }, (_, i) => {
  const r = around(rock(p, (i / 10) * Math.PI), rock(p, ((i + 1) / 10) * Math.PI));
  return { x: r.x - 1, y: r.y - 1, w: r.w + 2, h: r.h + ROCK.h - PLANK + 2 };
});

/** Rocks circle around a planet. In front of it they carry you across. Behind it they are only a picture. */
export const ring: PieceDef<State> = {
  type: 'landmark.ring', name: 'Ring of the planet', role: 'support', danger: 0.1, home: 'last-fragments',
  size: { cols: 2, rows: 2 },
  params: [
    { key: 'wide', label: 'From its middle to its end', min: 5, max: 15, step: 0.5, default: 9, unit: 'tiles' },
    { key: 'rocks', label: 'Rocks', min: 1, max: 10, step: 1, default: 6 },
    { key: 'lap', label: 'Once around in', min: 5, max: 24, step: 1, default: 12, unit: 's' },
    TURN,
  ],
  reach: p => arcs(p).reduce(around),
  occupies: arcs,
  create: () => ({ t: 0 }),
  step: ({ state: s }, dt) => { s.t += dt; },
  colliders: ({ piece, state: s }) => Array.from({ length: count(piece) }, (_, i) => ({ i, a: angle(piece, s.t, i) }))
    .flatMap(({ i, a }) => (inFront(a) ? [ride(rock(piece, a), rock(piece, angle(piece, s.t - STEP, i)), i)] : [])),
  draw: (g, { piece, state: s }, view) => {
    const c = middle(pieceRect(piece)), all = Array.from({ length: count(piece) }, (_, i) => ({ i, a: angle(piece, s.t, i) }));
    const long = wide(piece), high = Math.ceil(long * LEAN + long / FLAT) + 4;
    const corner = [Math.round(c.x - long - 4), Math.round(c.y) - high] as const;
    g.drawImage(dust(long, high, false), ...corner);
    for (const { i, a } of all) if (!inFront(a)) far(g, point(piece, a), Math.max(0, -Math.sin(a)), i);
    g.drawImage(planet(), Math.round(c.x) - PLANET - 1, Math.round(c.y) - PLANET - 1);
    g.drawImage(dust(long, high, true), ...corner);
    for (const { i, a } of all) if (inFront(a)) {
      const r = rock(piece, a), time = left(piece, a);
      near(g, Math.round(r.x), Math.round(r.y), i, time < WARN && (view.calm || Math.floor(view.time * 8) % 2 === 0));
    }
  },
};

const SAND = ['#33201f', '#855a4c', '#c79a68', '#ecd9ad'] as const;

/** Lit from the left above, with bands that lean like its ring. */
const planet = () => picture('ring planet', 2 * PLANET + 2, 2 * PLANET + 2, g => {
  for (let y = -PLANET; y <= PLANET; y++) for (let x = -PLANET; x <= PLANET; x++) {
    const d = Math.hypot(x, y) / PLANET;
    if (d > 1) continue;
    const across = y + x * LEAN + Math.sin(x / 13) * 1.6, row = Math.floor(across / 7), mix = across / 7 - row;
    const band = noise(row, 9) * (1 - mix) + noise(row + 1, 9) * mix, sun = (-x * 0.75 - y * 0.6) / PLANET;
    const level = 1.45 + sun * 1.5 + (band - 0.5) * 1.3 - Math.max(0, d - 0.85) * 3;
    px(g, SAND[Math.max(0, Math.min(3, Math.floor(level + bayer(x & 7, y & 7))))]!, x + PLANET + 1, y + PLANET + 1);
  }
});

/** The fine rings on both sides of the rocks' path. Thinner behind the planet. */
const dust = (long: number, high: number, front: boolean) => picture(`ring dust ${long} ${front}`, 2 * long + 8, 2 * high, g => {
  for (let y = 0; y < 2 * high; y++) for (let x = 0; x < 2 * long + 8; x++) {
    const dx = x - long - 4, dy = y - high + dx * LEAN, d = Math.hypot(dx, dy * FLAT) / long;
    if (d < 0.6 || d > 0.94 || dy > 0 !== front || Math.abs(d - 0.8) < 0.02) continue;
    const thick = noise(Math.floor(d * 40), 2) * 0.55 + (front ? 0.35 : 0.1);
    if (thick > bayer(x & 7, y & 7)) px(g, SAND[front ? (d > 0.8 ? 2 : 3) : 1]!, x, y);
  }
});

const shape = (seed: number, x: number, w: number, h: number): number => // how deep it hangs down in this column
  Math.max(2, Math.round((1 - Math.abs((x + 0.5) / w - 0.5 - (noise(seed, 1) - 0.5) * 0.2) ** 1.6 * 2.6) * h - noise(x >> 2, seed) * 3));

/** Only scenery: small, dull, and without the bright edge. */
function far(g: G, at: Vec, away: number, seed: number): void {
  const w = Math.round(ROCK.w - 14 * away), h = 8, x0 = Math.round(at.x - w / 2), y0 = Math.round(at.y);
  for (let x = 0; x < w; x++) px(g, x % 5 === 0 ? SAND[0] : '#4b3a44', x0 + x, y0, 1, shape(seed, x, w, h));
}
function near(g: G, x0: number, y0: number, seed: number, blink: boolean): void {
  for (let x = -1; x <= ROCK.w; x++) px(g, T.outline, x0 + x, y0 - 1, 1, 3 + (x < 0 || x === ROCK.w ? 2 : shape(seed, x, ROCK.w, ROCK.h)));
  for (let x = 0; x < ROCK.w; x++) for (let y = 2; y < shape(seed, x, ROCK.w, ROCK.h); y++) {
    const level = 3 - (y / ROCK.h) * 2.2 - (x / ROCK.w) * 0.8 - (noise((x + seed * 7) >> 2, y >> 1) < 0.2 ? 0.8 : 0);
    px(g, [T.deep, T.dark, T.mid, T.light][Math.max(0, Math.min(3, Math.floor(level + bayer(x & 7, y & 7))))]!, x0 + x, y0 + y);
  }
  for (let x = 0; x < ROCK.w; x += 4) px(g, blink ? ((x >> 2) % 2 ? COLOR.night : COLOR.ink) : T.edge, x0 + x, y0, 4, 2);
}
