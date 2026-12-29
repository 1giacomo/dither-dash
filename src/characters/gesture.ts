import type { Creature } from './creature';
import { frameOf, still } from './creature';
import { layer } from './cast/kit';
import { knees, lean, moved, onOne, rows, SOLE, type Figure } from './dance';
import { DUST, Frame, INK, NIGHT } from './frame';
import { GLITCH, type Legs } from './pose';

/**
 * Small things to do while a laser has to stop or a platform has to come back.
 * They bend the finished picture of a creature, so one gesture works for all of them.
 */

/** Where we are inside a gesture. */
interface Moment {
  /** Seconds since it began. */
  t: number;
  /** How much of it is over: 0 … 1. */
  u: number;
  legs: Legs;
}
interface Gesture {
  /** Seconds it takes. */
  long: number;
  /** Goes on until something better comes up. */
  stays?: boolean;
  /** The one moment that says it all, for whoever asked for less motion: 0 … 1. */
  still: number;
  at(m: Moment): Figure;
}

/** Up at the beginning, down at the end, 1 in between. */
const during = (u: number, edge = 0.15): number => Math.max(0, Math.min(1, u / edge, (1 - u) / edge));

/** An arm in front of the picture, with a pale hand. Nobody has arms until they need one. */
function arm(f: Frame, points: readonly (readonly [number, number])[], more?: (a: Frame) => void): Frame {
  const a = new Frame(), [x, y] = points[points.length - 1]!;
  a.path(points, 2, 'a');
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) a.set(Math.round(x) + dx, Math.round(y) + dy, INK);
  more?.(a);
  layer(f, a);
  return f;
}
/** The highest row of the head. */
function topOf(f: Frame): number {
  for (let y = -16; y < SOLE; y++) for (let x = 0; x < 9; x++) if (f.get(x, y)) return y;
  return 0;
}
/** The same behind it: only what is beside and above the body shows. */
function armBehind(f: Frame, points: readonly (readonly [number, number])[]): Frame {
  const out = arm(new Frame(), points);
  layer(out, f);
  return out;
}
/** The head looks back over the shoulder, the rest stays. It turns where it is, whatever sticks out behind. */
export function headBack(f: Frame): Frame {
  const filled = (x: number): number => { let n = 0; for (let y = -17; y < 5; y++) if (f.get(x, y)) n++; return n; };
  let left = -12, right = 12;
  while (left < right && filled(left) < 4) left++;
  while (right > left && filled(right) < 4) right--;
  const out = new Frame();
  f.each((x, y, value) => out.set(y < 5 ? left + right - x : x, y, value));
  return out;
}

const GESTURES = {
  /** Hello there. */
  wave: { long: 1.9, still: 0.5, at: ({ t, u }) => {
    const up = during(u), swing = Math.round(Math.sin(t * 13) * 2);
    return { pose: { rise: 0.2 }, shape: f => {
      const top = Math.max(-13, topOf(f) - 3);
      return armBehind(lean(f, up), up < 1 ? [[1, 7], [-5, 6 - Math.round(up * 5)]] : [[1, 7], [-5, 2], [-5 + swing, top]]);
    } };
  } },
  /** This may take a while. */
  sit: { long: 3, stays: true, still: 0.9, at: ({ t, legs }) => {
    const down = Math.min(4, Math.round(t * 16)), kick = t > 0.6 && t % 1.6 < 0.4 ? 1 : 0;
    return { pose: { feet: [{ x: legs.stand[0] + 1, lift: 0 }, { x: Math.min(7, legs.stand[1] + 2), lift: down > 2 ? kick : 0 }] }, shape: f => moved(knees(f, down), -1) };
  } },
  /** Is it time yet? The foot thinks so. */
  watch: { long: 2.6, still: 0.5, at: ({ t, u, legs }) => {
    const up = during(u, 0.12);
    return { pose: { feet: onOne(legs, 1, up === 1 && t % 0.36 < 0.18 ? 2 : 0), blink: false }, shape: f => (up < 1
      ? arm(f, [[1, 7], [3, 9]])
      : arm(rows(f, y => (y < 6 ? 1 : 0)), [[0, 7], [3, 10], [7, 8]], a => {
        // the watch, with one hand going round
        for (let y = 6; y < 10; y++) for (let x = 3; x < 7; x++) a.set(x, y + 1, x > 3 && x < 6 && y > 6 && y < 9 ? INK : NIGHT);
        const [hx, hy] = [[4, 8], [5, 8], [5, 9], [4, 9]][Math.floor(t * 4) & 3]!;
        a.set(hx!, hy!, NIGHT);
      })) };
  } },
  /** Down, and then as long as it goes. */
  stretch: { long: 2.1, still: 0.6, at: ({ t, u }) => {
    if (u < 0.22) return { pose: { blink: true }, shape: f => knees(f, 2) };
    const far = during((u - 0.22) / 0.78, 0.2), shake = far === 1 && t % 0.16 < 0.08 ? 1 : 0;
    return { pose: { blink: true, rise: -0.4 }, shape: f => {
      const long = knees(f, -Math.round(far * 3)), top = Math.max(-15, topOf(long) - Math.round(far * 4));
      return armBehind(armBehind(long, [[4, 9], [8, 4], [8, 0], [9 + shake, top]]), [[1, 6], [-4, 0], [-3 + shake, top + 1]]);
    } };
  } },
  /** Somebody there? */
  look: { long: 2.2, still: 0.2, at: ({ u }) => {
    const back = u > 0.08 && u < 0.45, up = u > 0.55 && u < 0.9;
    return { pose: { blink: u < 0.08 || (u > 0.45 && u < 0.5) }, shape: f => (back ? moved(headBack(f), -1) : lean(f, up ? -2 : 1)) };
  } },
  /** There is always an itch. */
  scratch: { long: 1.8, still: 0.5, at: ({ t, u, legs }) => {
    const busy = during(u, 0.12) === 1, fast = Math.floor(t * 18) % 2;
    return { pose: { feet: [{ x: legs.stand[0] - (busy ? 1 : 0), lift: busy ? 4 + fast * 2 : 0 }, { x: legs.stand[1], lift: 0 }], blink: busy }, shape: f => {
      const out = rows(f, y => (busy ? -Math.max(0, 7 - y) * 0.2 + (y < 3 ? fast : 0) : 0));
      return busy ? arm(out, [[1, 8], [-5, 5], [-3 + fast * 2, 1 - fast]]) : out;
    } };
  } },
  /** One of its own pixels, up and down again. */
  juggle: { long: 3, still: 0.3, at: ({ u }) => {
    const throws = u * 3, v = throws % 1, up = during(u, 0.06), high = 4 * v * (1 - v), n = Math.floor(throws);
    return { pose: { blink: false, rise: -high * 0.4 }, shape: f => {
      if (up < 1) return arm(f, [[1, 7], [-3, 6]]);
      const y = 1 - Math.round(high * (9 + n * 2)), x = -5 - Math.round((n % 2 ? 1 - v : v) * 2);
      arm(rows(f, r => (r < 6 && high > 0.5 ? -1 : 0)), [[1, 7], [-4, high < 0.2 ? 4 : 5]]);
      const ball = new Frame();
      ball.stamp(['ww', 'ww'], x, y);
      ball.set(x + 1, y + 1, DUST);
      layer(f, ball);
      return f;
    } };
  } },
  /** Thank you, thank you. */
  bow: { long: 1.7, still: 0.5, at: ({ u }) => {
    const low = during(u, 0.3);
    return { pose: { blink: low > 0.6, drag: Math.round(low * -2) }, shape: f => arm(moved(knees(rows(f, y => low * Math.max(0, 8 - y) * 0.45), low), -Math.round(low * 3)), [[1, 7], [-3 - Math.round(low * 2), 6 - Math.round(low * 3)]]) };
  } },
  /** Falls asleep standing up. Almost. */
  nod: { long: 3.2, still: 0.6, at: ({ u }) => {
    if (u > 0.82) return { pose: { blink: false, rise: -0.6 }, up: u < 0.88 ? 2 : 0, shape: f => (u < 0.9 ? knees(f, -1) : f) };
    const deep = u / 0.82;
    return { pose: { blink: true }, shape: f => moved(knees(rows(f, y => deep * Math.max(0, 7 - y) * 0.4), Math.round(deep * 2)), -Math.round(deep * 2)) };
  } },
  /** Big, with a hand in front of it. */
  yawn: { long: 2.3, still: 0.5, at: ({ t, u }) => {
    const wide = during(u, 0.25);
    return { pose: { blink: wide > 0.4, rise: -wide * 0.3 }, shape: f => {
      const back = moved(rows(knees(f, -Math.round(wide * 2)), y => -wide * Math.max(0, 7 - y) * 0.3), 0);
      return wide < 0.5 ? back : arm(back, [[5, 8], [8, 5], [7, 3 - (t % 0.5 < 0.25 ? 0 : 1)]]);
    } };
  } },
} satisfies Record<string, Gesture>;
export type GestureName = keyof typeof GESTURES;
export const GESTURE_NAMES = Object.keys(GESTURES) as GestureName[];
export const lengthOf = (name: GestureName): number => ((GESTURES[name] as Gesture).stays ? Infinity : GESTURES[name].long);

/** What comes first, for whom it says something. Everybody else begins somewhere. */
const FIRST: Partial<Record<string, GestureName>> = { fib: 'bow', moss: 'scratch', echo: 'stretch', blip: 'watch', spike: 'juggle', raw: 'yawn' };

/** The nth thing this creature does. Never the same twice in a row, and everything has its turn. */
export function gestureOf(c: Pick<Creature, 'id'>, n: number): GestureName {
  const all = GESTURE_NAMES, first = FIRST[c.id], seed = [...c.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  // 3 and 7 have nothing in common with 10, so every round visits all of them
  const from = first ? all.indexOf(first) : seed % all.length, stride = seed % 2 ? 3 : 7;
  return all[(from + n * stride) % all.length]!;
}

/** One moment of a gesture, `t` seconds after it began. null = it is over. Pure, like danceAt. */
export function gestureAt(c: Creature, name: GestureName, t: number, view: { time: number; calm: boolean }, glitch = GLITCH): { frame: Frame; up: number; facing: 1 | -1 } | null {
  const g: Gesture = GESTURES[name];
  if (t < 0 || (t >= g.long && !g.stays)) return null;
  // calm: one still picture of it
  const at = view.calm ? g.still * g.long : t, figure = g.at({ t: at, u: Math.min(1, at / g.long), legs: c.legs });
  const pose = still(c, 'idle', { clock: view.calm ? 0 : view.time + c.offset, glitch: view.calm ? 0 : glitch, ...figure.pose });
  const up = view.calm ? 0 : figure.up ?? 0;
  const frame = frameOf(c, pose, f => {
    const out = figure.shape?.(f) ?? f;
    out.each((x, y) => { if (y > SOLE + up) out.set(x, y, 0); });
    return out;
  });
  return { frame, up, facing: figure.facing ?? 1 };
}
