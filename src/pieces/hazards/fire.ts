import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { ParamSpec, Piece, PieceDef, Vec } from '../../core/types';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { box } from '../kit';
import { ahead, along, beat, blink, clocked, depth, disc, dot, mix, PHASE, reader, speedOf, sprite, stamp, sum, upright, WARN, type Clock } from './parts';

const FRAMES = 8;
const frameOf = (view: { time: number; calm: boolean }) => (view.calm ? 0 : Math.floor(view.time * 14) % FRAMES);

// ── Burner ────────────────────────────────────────────────────────────────

const flameParams: ParamSpec[] = [
  { key: 'range', label: 'Range', min: 0, max: 5, step: 1, default: 1, unit: 'tiles' },
  { key: 'rest', label: 'Rests for', min: 0.8, max: 4, step: 0.1, default: 1.3, unit: 's' },
  { key: 'burn', label: 'Burns for', min: 0.3, max: 3, step: 0.1, default: 0.9, unit: 's' },
  PHASE,
];
const num = reader(flameParams);
/** Resting, about to burn, growing, burning, dying down. */
const rhythm = (p: Piece) => [num(p, 'rest'), WARN, 0.12, num(p, 'burn'), 0.2];
const WARNING = 1, GROWING = 2, BURNING = 3;
const NOZZLE = 5; // px

function burning(p: Piece, t: number): number {
  const { step, u } = beat(t, rhythm(p));
  return step <= WARNING ? 0 : step === GROWING ? u : step === BURNING ? 1 : 1 - u;
}
/** How far the fire goes from the base, in px. */
const flameEnd = (p: Piece) => depth(pieceRect(p), p.rot) + num(p, 'range') * TILE;

/** Tongues of fire: hot at the bottom and inside, ragged at the top. */
const fire = (w: number, h: number, frame: number) => sprite(`fire/${w}/${h}/${frame}`, w, h, (x, y) => {
  const up = 1 - (y + 0.5) / h, side = Math.abs(((x + 0.5) % TILE) / TILE - 0.5) * 2;
  const lick = noise(Math.floor(x / 2) + frame * 31, 5) * 0.35 + 0.1 * Math.sin(y * 0.7 + frame * 0.785 * 2 + x);
  const heat = 1.25 - up - side * side * 0.55 * (0.4 + up) - lick * (0.3 + up);
  if (heat <= 0.08) return null;
  return mix([COLOR.crimson, COLOR.red, COLOR.red, COLOR.ink], heat * 2.6 - side * 0.8, x, y);
});

export const flame: PieceDef<Clock> = {
  type: 'hazard.flame', name: 'Burner', role: 'hazard', danger: 0.4,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 3, rows: 1 },
  rotations: [0, 1, 2, 3], needsSurface: true, params: flameParams,
  reach: p => ahead(pieceRect(p), p.rot, 0, flameEnd(p), 0),
  ...clocked(p => sum(rhythm(p))),
  colliders: rt => {
    const p = rt.piece, now = burning(p, rt.state.t);
    if (now < 0.3) return [];
    // stops short of the ragged top
    return [box(ahead(pieceRect(p), p.rot, 0, NOZZLE + (flameEnd(p) - NOZZLE) * 0.85 * now, 3.5), 'hazard')];
  },
  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), long = along(r, p.rot), left = -long / 2;
    const { step, u } = beat(rt.state.t, rhythm(p)), warning = step === WARNING;
    upright(g, r, p.rot);
    // small steps, so only a few pictures are needed
    const high = warning ? 6 : Math.round(((flameEnd(p) - NOZZLE) * burning(p, rt.state.t)) / 4) * 4;
    if (high > 0) {
      const tall = Math.max(4, Math.min(high, flameEnd(p) - NOZZLE));
      g.drawImage(fire(long, tall, frameOf(view)), left, -NOZZLE - tall);
    }
    if (warning && !view.calm) for (let i = 0; i < long / 4; i++) {
      // sparks jump out before the fire does
      const life = (u * 3 + noise(i, p.id)) % 1;
      g.fillStyle = COLOR.ink;
      g.fillRect(left + 2 + Math.floor(noise(i, 3) * (long - 4)), -NOZZLE - 2 - Math.round(life * 9), 1, 1);
    }
    for (let x = left; x < long / 2; x += TILE) {
      g.fillStyle = COLOR.night;
      g.fillRect(x + 1, -NOZZLE, 14, NOZZLE);
      g.fillStyle = COLOR.crimson;
      g.fillRect(x + 1, -2, 14, 2);
      g.fillRect(x + 1, -NOZZLE, 2, NOZZLE);
      g.fillRect(x + 13, -NOZZLE, 2, NOZZLE);
      g.fillStyle = step === 0 ? COLOR.crimson : warning && !blink(view) ? COLOR.red : COLOR.ink;
      for (let i = 0; i < 3; i++) g.fillRect(x + 4 + i * 3, -NOZZLE, 2, 2);
    }
  },
};

// ── Leaping ember ─────────────────────────────────────────────────────────

const leapParams: ParamSpec[] = [
  { key: 'range', label: 'Leap height', min: 1, max: 10, step: 1, default: 3, unit: 'tiles' },
  { key: 'rest', label: 'Rests for', min: 0.6, max: 4, step: 0.1, default: 1, unit: 's' },
  PHASE,
];
const leap = reader(leapParams);
const PULL = 480;  // px/s², its own gravity: slower than the player's, easier to read
const EMBER = 14;  // px, as drawn

const nest = (p: Piece): Vec => { const r = pieceRect(p); return { x: r.x + r.w / 2, y: r.y + r.h - EMBER / 2 }; };
/** Its top just touches the last tile in range. */
const leapHeight = (p: Piece) => leap(p, 'range') * TILE + pieceRect(p).h - EMBER;
const airTime = (p: Piece) => 2 * Math.sqrt((2 * leapHeight(p)) / PULL);
const leapRhythm = (p: Piece) => [leap(p, 'rest'), WARN, airTime(p)];
const IN_THE_AIR = 2;

/** How high above its nest, in px. */
function height(p: Piece, t: number): number {
  const { step, since } = beat(t, leapRhythm(p));
  return step === IN_THE_AIR ? (PULL / 2) * since * (airTime(p) - since) : 0;
}

/** A drop of fire with its tail pointing down. */
const drop = (frame: number) => sprite(`ember/${frame}`, EMBER, 24, (x, y) => {
  const R = EMBER / 2, dx = x + 0.5 - R, dy = y + 0.5 - R;
  const r = dy < 0 ? Math.hypot(dx, dy) / R : Math.max(Math.abs(dx) / (R * (1 - dy / 18)), Math.hypot(dx, dy * 0.35) / R);
  const ragged = dy > 3 ? noise(x + frame * 17, Math.floor(y / 2)) * (dy / 18) : 0;
  if (r + ragged > 1) return null;
  return mix([COLOR.crimson, COLOR.red, COLOR.ink, COLOR.ink], 3.2 - r * 2.6 - Math.max(0, dy) * 0.16, x, y);
});

export const leaper: PieceDef<Clock> = {
  type: 'hazard.leaper', name: 'Leaping ember', role: 'hazard', danger: 0.45,
  size: { cols: 1, rows: 1 }, params: leapParams,
  reach: p => ahead(pieceRect(p), 0, 0, pieceRect(p).h + leap(p, 'range') * TILE, 0),
  ...clocked(p => sum(leapRhythm(p))),
  colliders: rt => {
    const p = rt.piece, up = height(p, rt.state.t), at = nest(p);
    return up > 2 ? [disc({ x: at.x, y: at.y - up }, EMBER - 3)] : [];
  },
  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), at = nest(p), t = rt.state.t;
    const { step, u } = beat(t, leapRhythm(p)), up = height(p, t);
    if (up > 2) {
      const falling = speedOf(s => height(p, s), t) < 0, picture = drop(frameOf(view));
      g.save();
      // the tail never leaves the nest
      g.beginPath();
      g.rect(r.x, r.y - 999, r.w, 999 + r.h - 5);
      g.clip();
      g.translate(Math.round(at.x), Math.round(at.y - up));
      if (falling) g.scale(1, -1);
      g.drawImage(picture, -EMBER / 2, -EMBER / 2);
      g.restore();
    }
    // a bowl of embers that boils over before it leaps
    const y = r.y + r.h, awake = step > 0;
    for (let i = 0; i < 7; i++) {
      const slim = Math.max(0, i - 3);
      g.fillStyle = COLOR.crimson;
      g.fillRect(r.x + 1 + slim, y - 7 + i, r.w - 2 - slim * 2, 1);
      if (i === 6) continue;
      g.fillStyle = COLOR.night;
      g.fillRect(r.x + 2 + slim, y - 7 + i, r.w - 4 - slim * 2, 1);
    }
    g.fillStyle = awake && blink(view) ? COLOR.ink : COLOR.red;
    g.fillRect(r.x + 3, y - 7, r.w - 6, 2);
    if (step === WARNING) {
      if (view.calm) stamp(g, bump(), { x: at.x, y: y - 9 });
      else for (let i = 0; i < 5; i++) {
        const life = (u * 3 + noise(i, p.id)) % 1;
        dot(g, r.x + 4 + noise(i, 8) * 8, y - 8 - life * 8, life < 0.5 ? 2 : 1, i % 2 ? COLOR.ink : COLOR.red);
      }
    }
  },
};

/** The top of the ember, looking out of the bowl. */
const bump = () => sprite('ember/bump', 8, 4, (x, y) => {
  const r = Math.hypot(x - 3.5, y - 4) / 4;
  return r > 1 ? null : r < 0.6 ? COLOR.ink : COLOR.red;
});
