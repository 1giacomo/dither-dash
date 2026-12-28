import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { Collider, ParamSpec, Piece, PieceDef, Rot } from '../../core/types';
import { noise } from '../../design/glitch';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { box } from '../kit';
import { ahead, beat, blink, clocked, drawCasing, hot, PHASE, reader, sum, upright, WARN, type Clock } from './parts';

/** Both are blocks one can stand on, except on the side they shoot from. */
const casing = (p: Piece): Collider => box(pieceRect(p), 'solid');
const pointsUp = (rot: Rot) => rot === 0;

// ── Turret ────────────────────────────────────────────────────────────────

const turretParams: ParamSpec[] = [
  { key: 'range', label: 'Range', min: 2, max: 24, step: 1, default: 7, unit: 'tiles' },
  { key: 'every', label: 'Time between darts', min: 1, max: 4, step: 0.1, default: 1.6, unit: 's' },
  { key: 'speed', label: 'Dart speed', min: 3, max: 14, step: 0.5, default: 7, unit: 'tiles/s' },
  PHASE,
];
const turretNum = reader(turretParams);
const DART = 10; // px long
const dartSpeed = (p: Piece) => turretNum(p, 'speed') * TILE;
const turretEnd = (p: Piece) => TILE * (1 + turretNum(p, 'range'));

/**
 * Every dart in the air: how far its tip is from the back of the turret, and
 * a number that stays with it for its whole flight. Dart n leaves at
 * n × every + WARN, so no list has to be kept.
 */
function darts(p: Piece, t: number): { tip: number; slot: number }[] {
  const every = turretNum(p, 'every'), speed = dartSpeed(p);
  const flight = (turretNum(p, 'range') * TILE) / speed, slots = Math.ceil(flight / every) + 1;
  const out: { tip: number; slot: number }[] = [];
  for (let n = Math.floor((t - WARN) / every); ; n--) {
    const age = t - WARN - n * every;
    if (age > flight) return out;
    out.push({ tip: TILE + age * speed, slot: ((n % slots) + slots) % slots });
  }
}

export const turret: PieceDef<Clock> = {
  type: 'hazard.turret', name: 'Dart turret', role: 'hazard', danger: 0.6,
  size: { cols: 1, rows: 1 }, rotations: [0, 1, 2, 3], params: turretParams,
  reach: p => ahead(pieceRect(p), p.rot, 0, turretEnd(p), 0),
  ...clocked(p => turretNum(p, 'every')),
  colliders: rt => {
    const p = rt.piece, list = [casing(p)];
    for (const { tip, slot } of darts(p, rt.state.t)) {
      const tail = Math.max(TILE, tip - DART + 2);
      if (tip - tail >= 1) list.push(box(ahead(pieceRect(p), p.rot, tail, tip, 6.5), 'hazard', { part: 1 + slot }));
    }
    return list;
  },
  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), every = turretNum(p, 'every');
    const loading = ((rt.state.t % every) + every) % every, charge = loading < WARN ? loading / WARN : 0;
    drawCasing(g, r, !pointsUp(p.rot));
    upright(g, r, p.rot);
    // the barrel, glowing from the bottom up before each shot
    ditherRect(g, { x: -6, y: -7, w: 12, h: 5 }, COLOR.crimson, 0.6);
    g.fillStyle = COLOR.red;
    g.fillRect(-4, -TILE, 8, 11);
    g.fillStyle = COLOR.ink;
    g.fillRect(-5, -TILE, 10, 2);
    g.fillStyle = COLOR.night;
    g.fillRect(-2, -TILE, 4, 9);
    const glow = Math.ceil(charge * 9);
    g.fillStyle = COLOR.red;
    g.fillRect(-2, -TILE + 9 - glow, 4, glow);
    if (charge > 0.4) {
      g.fillStyle = blink(view) ? COLOR.ink : COLOR.red;
      g.fillRect(-2, -TILE, 4, 3);
    }
    for (const { tip, slot } of darts(p, rt.state.t)) {
      const nose = Math.round(tip), tail = Math.max(TILE, nose - DART);
      const part = (from: number, to: number, half: number, color: string) => {
        const a = Math.max(tail, nose - from), b = nose - to;
        if (b > a) { g.fillStyle = color; g.fillRect(-half, -b, half * 2, b - a); }
      };
      part(DART, DART - 3, 3, COLOR.crimson);
      part(DART - 1, 3, 1, COLOR.red);
      part(6, 2, 2, COLOR.red);
      part(4, 0, 1, hot(view, slot));
    }
    // a puff where the last one ran out
    const gone = (((rt.state.t - WARN - (turretEnd(p) - TILE) / dartSpeed(p)) % every) + every) % every;
    if (gone < 0.12) for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? COLOR.red : COLOR.ink;
      g.fillRect(Math.round((noise(i, p.id) - 0.5) * (6 + gone * 60)), -turretEnd(p) + Math.round(noise(i, 4) * 6), 1, 1);
    }
  },
};

// ── Laser ─────────────────────────────────────────────────────────────────

const laserParams: ParamSpec[] = [
  { key: 'range', label: 'Range', min: 1, max: 24, step: 1, default: 5, unit: 'tiles' },
  { key: 'off', label: 'Off for', min: 0.8, max: 4, step: 0.1, default: 1.2, unit: 's' },
  { key: 'on', label: 'On for', min: 0.3, max: 3, step: 0.1, default: 1, unit: 's' },
  PHASE,
];
const laserNum = reader(laserParams);
const laserRhythm = (p: Piece) => [laserNum(p, 'off'), WARN + 0.1, laserNum(p, 'on')];
const OFF = 0, AIMING = 1;
const laserEnd = (p: Piece) => TILE * (1 + laserNum(p, 'range'));

export const laser: PieceDef<Clock> = {
  type: 'hazard.laser', name: 'Laser', role: 'hazard', danger: 0.5,
  size: { cols: 1, rows: 1 }, rotations: [0, 1, 2, 3], params: laserParams,
  reach: p => ahead(pieceRect(p), p.rot, 0, laserEnd(p), 0),
  ...clocked(p => sum(laserRhythm(p))),
  colliders: rt => {
    const p = rt.piece, list = [casing(p)];
    if (beat(rt.state.t, laserRhythm(p)).step > AIMING) list.push(box(ahead(pieceRect(p), p.rot, TILE, laserEnd(p), 6), 'hazard', { part: 1 }));
    return list;
  },
  draw: (g, rt, view) => {
    const p = rt.piece, r = pieceRect(p), end = laserEnd(p), { step } = beat(rt.state.t, laserRhythm(p));
    drawCasing(g, r, !pointsUp(p.rot));
    upright(g, r, p.rot);
    // a lens, and a cap where the beam will end
    for (let i = 0; i < 5; i++) {
      g.fillStyle = step === OFF ? COLOR.crimson : COLOR.red;
      g.fillRect(-1 - i, -13 + i, 2 + i * 2, 1);
      g.fillRect(-1 - i, -4 - i, 2 + i * 2, 1);
    }
    g.fillStyle = step === OFF ? COLOR.night : step === AIMING && !blink(view) ? COLOR.red : COLOR.ink;
    g.fillRect(-2, -10, 4, 4);
    g.fillStyle = COLOR.crimson;
    g.fillRect(-5, -end, 10, 2);
    g.fillRect(-3, -TILE - 1, 6, 1);
    if (step === OFF) return;
    if (step === AIMING) {
      // a dotted line that runs towards the end: here it comes
      const run = view.calm ? 0 : Math.floor(view.time * 24) % 8;
      g.fillStyle = COLOR.red;
      for (let y = TILE + 1 + run; y < end - 3; y += 8) g.fillRect(-1, -y - 3, 2, 3);
      return;
    }
    const wide = view.calm || noise(Math.floor(view.time * 20), p.id) > 0.3 ? 4 : 3, long = end - TILE - 2;
    ditherRect(g, { x: -wide - 1, y: -end + 2, w: wide * 2 + 2, h: long }, COLOR.crimson, 0.5);
    g.fillStyle = COLOR.red;
    g.fillRect(-wide + 1, -end + 2, wide * 2 - 2, long);
    g.fillStyle = COLOR.ink;
    g.fillRect(-1, -end + 2, 2, long);
    // sparks where it hits
    const frame = view.calm ? 0 : Math.floor(view.time * 16);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = i % 2 ? COLOR.ink : COLOR.red;
      g.fillRect(Math.round((noise(frame, i) - 0.5) * 13), -end + 2 + Math.floor(noise(frame + 9, i) * 6), 1, 1);
    }
  },
};
