import type { View } from '../core/types';
import { bayer } from '../design/dither';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';
import { FRONT, frameOf, still, type Creature } from './creature';
import { Frame, MAIN, SHADE } from './frame';
import { footAt, GLITCH, type Foot, type Legs, type Pose } from './pose';

/** How somebody dances: figure after figure, four beats each, over and over. */
export interface Dance {
  /** Beats per second. */
  tempo: number;
  steps: readonly StepName[];
}

/** Where we are inside a figure. */
interface Beat {
  /** Beats since the figure began: 0 … 4. */
  b: number;
  /** Which beat: 0, 1, 2 or 3. */
  n: number;
  /** How much of this beat is over: 0 … 1. */
  u: number;
  legs: Legs;
}
interface Figure {
  /** What the creature itself does. It draws that in its own way, tail and ears included. */
  pose?: Partial<Pose>;
  /** What happens to the finished picture. */
  shape?(f: Frame): Frame;
  /** Off the ground, in pixels. */
  up?: number;
  facing?: 1 | -1;
  /** So many copies dance along behind, half a beat late each. */
  copies?: number;
}

// ── What can be done to a picture ─────────────────────────────────────────

/** The picture is bent, turned and squeezed around the middle of the collision box, standing on row 13. */
const MIDDLE = 4.5, SOLE = 13;

const moved = (f: Frame, dx: number, dy = 0): Frame => {
  if (!dx && !dy) return f;
  const out = new Frame();
  out.add(f, dx, dy);
  return out;
};
/** Every row goes sideways by its own amount. */
function rows(f: Frame, by: (y: number) => number): Frame {
  const out = new Frame();
  f.each((x, y, value) => out.set(x + Math.round(by(y)), y, value));
  return out;
}
const lean = (f: Frame, by: number): Frame => rows(f, y => (by * (SOLE - y)) / 14);
/** Knees bent (+) or on tiptoe (-). */
const knees = (f: Frame, by: number): Frame => { f.stretch(8, -Math.round(by)); return f; };
/** Narrower and flatter, or wider and taller. */
function squeeze(f: Frame, kx: number, ky = 1): Frame {
  const out = new Frame(), wide = Math.max(0.22, kx);
  let bottom = -99;
  for (let y = -17; y <= SOLE; y++) for (let x = -30; x < 30; x++) {
    const value = f.get(Math.round(MIDDLE + (x - MIDDLE) / wide), Math.round(SOLE - (SOLE - y) / ky));
    if (value) { out.set(x, y, value); bottom = y; }
  }
  // seen from the side a thin leg can disappear: stand on what is left
  return moved(out, 0, SOLE - bottom);
}
/** Back onto the ground after a turn, and not ahead of the collision box. */
function settled(f: Frame): Frame {
  let left = 99, right = -99, bottom = -99;
  f.each((x, y) => { left = Math.min(left, x); right = Math.max(right, x); bottom = Math.max(bottom, y); });
  return moved(f, Math.min(Math.round(MIDDLE - (left + right) / 2), FRONT - right), SOLE - bottom);
}
/** Lying on its back, standing on its head, … */
function turned(f: Frame, quarters: number): Frame {
  const out = new Frame();
  f.each((x, y, value) => {
    // kept inside the picture while it turns: settled() puts it back
    const dx = x - 4, dy = y - 4;
    const [tx, ty] = [[dx, dy], [dy, -dx], [-dx, -dy], [-dy, dx]][quarters & 3]!;
    out.set(tx! + 2, ty! + 4, value);
  });
  return settled(out);
}

/** One foot up. */
const onOne = ({ stand }: Legs, which: number, lift: number): [Foot, Foot] =>
  [{ x: stand[0], lift: which ? 0 : lift }, { x: stand[1], lift: which ? lift : 0 }];
/** Legs as if walking, wherever the body goes. */
const walking = (legs: Legs, distance: number): Partial<Pose> => ({
  move: 'walk', distance, feet: [footAt(distance + legs.walk.stride / 2, legs.walk, legs.front), footAt(distance, legs.walk, legs.front)],
});
const turn = (n: number): 1 | -1 => (n % 2 ? -1 : 1);

// ── The figures ───────────────────────────────────────────────────────────

const STEPS = {
  /** Down on every beat, a foot up in between. */
  groove: ({ n, u, legs }) => ({
    pose: { feet: onOne(legs, n % 2, u > 0.4 ? 3 : 0), drag: turn(n) }, facing: turn(n >> 1), shape: f => knees(f, u < 0.35 ? 3 : 0),
  }),
  /** From one side to the other. */
  sway: ({ b, n, u, legs }) => {
    const side = Math.sin(b * Math.PI);
    return { pose: { feet: onOne(legs, n % 2, u > 0.25 && u < 0.75 ? 2 : 0), drag: Math.round(-side * 2), rise: side * 0.4 }, shape: f => moved(lean(f, side * 4), -3) };
  },
  /** Two steps back, two steps forward. */
  step: ({ b, u, legs }) => {
    const x = Math.round(5 * Math.cos((b * Math.PI) / 2)) - 5;
    return { pose: { ...walking(legs, x * 2), bob: u % 0.5 < 0.25 ? 1 : 0 }, shape: f => moved(lean(f, Math.sin((b * Math.PI) / 2) * -2), x - 2) };
  },
  /** Walks forward and goes backward, then jumps back into place. */
  moonwalk: ({ b, legs }) => {
    const x = b < 3.6 ? Math.round(b * 4) : 0;
    return { pose: walking(legs, Math.round(b * 13)), shape: f => { const out = moved(lean(f, 2), -x - 2); if (b >= 3.6) out.ghost(f, -14, 0, 0.6); return out; } };
  },
  /** Three times round, then a pose. */
  spin: ({ b, legs }) => {
    if (b >= 3) return { pose: { move: 'win' }, shape: f => knees(f, b < 3.2 ? 2 : -1) };
    const side = Math.cos(b * Math.PI * 2);
    return { pose: { feet: onOne(legs, 0, 3), blink: true, lift: 1 }, facing: side < 0 ? -1 : 1, shape: f => squeeze(f, Math.abs(side)) };
  },
  /** The top looks one way, the feet the other. */
  twist: ({ b, legs }) => {
    const half = Math.floor(b * 2), down = b % 0.5 < 0.25 ? 2 : 0;
    return { pose: { feet: onOne(legs, half % 2, 2) }, shape: f => {
      if (half % 2) { const other = f.mirrored(); for (let y = -17; y < 5; y++) for (let x = -30; x < 30; x++) f.set(x, y, other.get(x, y)); }
      return knees(moved(f, -1 - (half % 2)), down);
    } };
  },
  /** A wave runs through the body. */
  wave: ({ b }) => ({ pose: { rise: Math.sin(b * Math.PI) * 0.6 }, shape: f => rows(f, y => 2.6 * Math.sin(y * 0.42 + b * Math.PI) * Math.min(1, (12 - y) / 5) - 2) }),
  /** Everything snaps from place to place. Nothing moves in between. */
  robot: ({ b, legs }) => {
    const [top, middle, low, foot] = [[2, 0, 0, 0], [2, -1, 1, 0], [-2, 1, 1, 0], [-2, 0, 0, 3], [0, 2, 0, 3], [0, -2, 2, 0], [2, -2, 2, 0], [-1, 1, 0, 3]][Math.floor(b * 2)]!;
    return { pose: { feet: onOne(legs, Math.floor(b) % 2, foot!), blink: false }, facing: b >= 2 ? -1 : 1, shape: f => moved(rows(knees(f, low!), y => (y < 1 ? top! : y < 8 ? middle! : 0)), -2) };
  },
  /** Head down, head up, twice a beat. */
  headbang: ({ b, legs }) => {
    const down = b % 0.5 < 0.25;
    return { pose: { feet: onOne(legs, 0, 0), drag: down ? -3 : 3, blink: down }, shape: f => moved(knees(rows(f, y => (down ? Math.max(0, 7 - y) * 0.42 : 0)), down ? 2 : 0), -4) };
  },
  /** A little jump on every beat. */
  hop: ({ n, u, legs }) => {
    const up = Math.round(6 * Math.sin(Math.min(1, u / 0.8) * Math.PI));
    return up > 0
      ? { up, facing: turn(n), pose: { move: u < 0.4 ? 'jump' : 'fall', rise: -Math.cos((u / 0.8) * Math.PI), feet: [{ x: legs.stand[0] - 1, lift: 1 }, { x: legs.stand[1] + 1, lift: 2 }] } }
      : { facing: turn(n), pose: { thud: 0.6 }, shape: f => knees(f, 2) };
  },
  /** The picture comes in slices, and every slice has its own idea. */
  shuffle: ({ b, n, legs }) => ({
    pose: { feet: onOne(legs, n % 2, 2) }, shape: f => rows(f, y => 3 * Math.sin(b * Math.PI + Math.floor((y + 20) / 4) * 2.1) - 3),
  }),
  /** Upside down, kicking. */
  headstand: ({ b, n, u, legs }) => {
    if (b < 0.3 || b > 3.7) return { shape: f => turned(f, b < 2 ? 1 : 3) };
    const side = Math.cos(b * Math.PI);
    return { pose: { feet: onOne(legs, n % 2, u < 0.5 ? 4 : 1) }, facing: side < 0 ? -1 : 1, shape: f => squeeze(turned(f, 2), 0.45 + 0.55 * Math.abs(side)) };
  },
  /** Round and round on the floor. */
  windmill: ({ b }) => ({ pose: { blink: b % 1 > 0.5 }, shape: f => turned(f, Math.floor(b * 2)) }),
  /** Flat and wide, tall and thin. */
  squash: ({ b }) => {
    const tall = Math.sin(b * Math.PI * 2);
    return { facing: b >= 2 ? -1 : 1, shape: f => moved(squeeze(f, 1 - 0.2 * tall, 1 + 0.26 * tall), tall < 0 ? -1 : 0) };
  },
  /** Not alone any more. */
  chorus: ({ n, u, legs }) => ({ copies: 2, pose: { feet: onOne(legs, n % 2, u > 0.4 ? 3 : 0) }, shape: f => knees(f, u < 0.35 ? 3 : -1) }),
  /** Light and dark change places. Once a beat, never faster. */
  negative: ({ n, u, legs }) => ({
    pose: { feet: onOne(legs, n % 2, u > 0.4 ? 2 : 0) },
    shape: f => { if (n % 2) f.each((x, y, value) => f.set(x, y, value === MAIN ? SHADE : value === SHADE ? MAIN : value)); return knees(f, u < 0.35 ? 2 : 0); },
  }),
  /** Forgets the ground for a while. */
  float: ({ b, legs }) => ({
    up: Math.round(3 - 3 * Math.cos((b * Math.PI) / 2)), pose: { rise: -Math.sin((b * Math.PI) / 2) * 0.6, feet: onOne(legs, 0, 0) }, shape: f => moved(lean(f, Math.sin(b * Math.PI) * 3), -2),
  }),
  /** As if it had won already. */
  cheer: ({ n, u }) => ({ pose: { move: 'win' }, facing: turn(n), up: Math.round(3 * Math.sin(u * Math.PI)), shape: f => knees(f, u < 0.15 ? 2 : 0) }),
  /** Leans back until it fits under a stick that isn't there. */
  limbo: ({ b, legs }) => {
    const low = Math.sin((b / 4) * Math.PI);
    return { pose: walking(legs, Math.round(b * 5)), shape: f => rows(knees(f, low * 4), y => -low * Math.max(0, 11 - y) * 0.6) };
  },
  /** The whole weight on one foot, then on the other. */
  stomp: ({ n, u, legs }) => ({
    pose: { feet: onOne(legs, n % 2, u < 0.55 ? 5 : 0), dust: u > 0.55 && u < 0.8 ? n + 1 : 0, thud: u > 0.55 ? 0.8 : 0 },
    shape: f => (u < 0.55 ? moved(lean(f, turn(n) * 3), -2) : moved(knees(f, u < 0.8 ? 3 : 1), -2)),
  }),
} satisfies Record<string, (at: Beat) => Figure>;
export type StepName = keyof typeof STEPS;
export const STEP_NAMES = Object.keys(STEPS) as StepName[];

const BEATS = 4;

/** One moment of the dance. Pure: the same time always gives the same picture. */
export function danceAt(c: Creature, time: number, view: { calm: boolean }, glitch = GLITCH, copy = false): { frame: Frame; up: number; facing: 1 | -1 } {
  // calm: swaying, slowly, and nothing else
  const tempo = view.calm ? c.dance.tempo / 4 : c.dance.tempo, steps = view.calm ? ['sway'] as const : c.dance.steps;
  const beats = Math.max(0, time) * tempo, b = beats % BEATS, at: Beat = { b, n: Math.floor(b), u: b % 1, legs: c.legs };
  const figure: Figure = STEPS[steps[Math.floor(beats / BEATS) % steps.length]!](at);
  const pose = still(c, 'idle', { clock: view.calm ? 0 : time + c.offset, glitch: view.calm ? 0 : glitch, ...figure.pose });
  const frame = frameOf(c, pose, drawn => {
    const f = figure.shape?.(drawn) ?? drawn;
    if (!copy) for (let i = 1; i <= (figure.copies ?? 0); i++) f.ghost(danceAt(c, time - (i * 0.5) / tempo, view, glitch, true).frame, -13 * i, 0, 0.8 - i * 0.2);
    // tails hang down in a jump, but these jumps are low: nothing goes into the ground
    const ground = SOLE + (figure.up ?? 0);
    f.each((x, y) => { if (y > ground) f.set(x, y, 0); });
    return f;
  });
  return { frame, up: figure.up ?? 0, facing: figure.facing ?? 1 };
}

const NOTE = ['.wwww', '.w..w', '.w..w', 'ww.ww', 'ww.ww'], QUAVER = ['..w', '..ww', '..w', 'www', 'ww.'];

/** Dancing at (x, y), the collision box as in PlayerState. A note goes up every other beat. */
export function drawDanceOf(g: CanvasRenderingContext2D, c: Creature, x: number, y: number, facing: 1 | -1, view: View, glitch = GLITCH): void {
  const left = Math.round(x), top = Math.round(y), { frame, up, facing: side } = danceAt(c, view.time, view, glitch);
  frame.paint(g, left, top - up, (facing * side) as 1 | -1, c);
  if (view.calm) return;
  const beats = view.time * c.dance.tempo * 0.5, t = beats % 1, count = Math.floor(beats), note = new Frame();
  note.stamp(count % 3 ? QUAVER : NOTE, 0, 0);
  note.outline(99);
  const nx = left + (count % 2 ? 11 : -9) + Math.round(Math.sin(t * 7)), ny = top - 9 - Math.round(t * 9);
  note.each((dx, dy, value) => {
    // thins out on the way up
    if (bayer(dx & 7, dy & 7) < (t - 0.5) * 2) return;
    g.fillStyle = value === 4 ? T.outline : COLOR.ink;
    g.fillRect(nx + dx, ny + dy, 1, 1);
  });
}

// ── The key ───────────────────────────────────────────────────────────────

/** The physical key that starts and ends the dance. */
export const DANCE_KEY = 'KeyF';
/** Whoever stands still while this is on dances. Drawing only: the simulation never hears of it. */
export const party = { on: false };

/** F starts and stops the dance. Any other key means there is something better to do. */
export function danceOnKey(target: Pick<Window, 'addEventListener'>): void {
  target.addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const el = e.target as Partial<HTMLElement> | null;
    if (el?.matches?.('input:not([type=range], [type=checkbox], [type=radio]), textarea, select') || el?.isContentEditable) return; // typing
    party.on = e.code === DANCE_KEY && !party.on;
  });
}
