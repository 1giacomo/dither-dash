import { PLAYER_W } from '../core/constants';
import type { PlayerState } from '../core/types';
import { noise } from '../design/glitch';
import type { Dance } from './dance';
import { DUST, Frame, tilt, type Tint } from './frame';
import type { Foot, Legs, Pose } from './pose';

/** How one character is put together. They all move the same way, only the drawing differs. */
export interface Creature extends Tint {
  id: string;
  name: string;
  legs: Legs;
  /** Keeps blinking and breathing out of step with the others. */
  offset: number;
  /** Stand this far back, so that the front of the drawing is the front of the collision box. */
  back?: number;
  /** The same while sliding, when the front is a wall. */
  onWall?: number;
  /** What it dances. */
  dance: Dance;
  /** Draw the pose into an empty frame. The rim is added afterwards. */
  build(f: Frame, pose: Pose): void;
  /** How it celebrates, by seconds since winning. Default: one jump with a spin, then a hop. */
  cheer?(age: number): Cheer;
  /** How one pixel leaves when it dies. a and b are random numbers from 0 to 1. Default: a burst. */
  scatter?(x: number, y: number, a: number, b: number): Shard;
}
export interface Cheer { up: number; facing: 1 | -1; stretch: number }
/** Waits, then flies off at (vx, vy) and falls. `stay` > 0 lets it vanish later than the rest. */
export interface Shard { wait: number; vx: number; vy: number; fall: number; stay?: number }

/** A leg from the hip to the foot, and the foot itself. (x, y) of the hip is a pixel. */
export function leg(f: Frame, hipX: number, hipY: number, foot: Foot, sole: readonly string[], ankle: number, value: number): void {
  const top = 14 - sole.length - foot.lift;
  if (top > hipY) f.line(hipX, hipY, foot.x + ankle, top, value);
  f.stamp(sole, foot.x, top);
}

/**
 * Bend a finished body to the pose, then put the face on in one piece, so
 * leaning never tears the eyes. `belly` is the row that stretches.
 */
export function bend(b: Frame, pose: Pose, belly: number, pivot: number, face: readonly string[], x: number, y: number): void {
  b.stretch(belly, pose.stretch);
  b.lean(pivot, pose.lean);
  b.stamp(face, x + tilt(y - pose.stretch + 1, pivot, pose.lean), y - pose.stretch);
}

/** Everybody loses a slice now and then, backwards. The feet stay where they are. */
function tear(f: Frame, pose: Pose): void {
  if (!pose.clock) return;
  const beat = Math.floor(pose.clock * 10);
  for (let i = 0; i < 3; i++) {
    if (noise(beat, 60 + i) > pose.glitch * 0.1) continue;
    const from = -6 + Math.floor(noise(beat, 70 + i) * 15), tall = Math.floor(noise(beat, 80 + i) * 3);
    f.slip(from, Math.min(10, from + tall), -1 - Math.round(noise(beat, 90 + i) * (1 + 4 * pose.glitch)));
  }
}

/**
 * Last column that may be drawn, beside the collision box and above its top. Whatever is wider
 * than the box sticks out behind or above it, so what touches a spike is what the player sees.
 * The dark rim comes on top of this.
 */
export const FRONT = PLAYER_W - 1, FRONT_ABOVE = PLAYER_W + 2;

/** Whoever leans needs one more pixel. */
const backOf = (c: Creature, pose: Pose): number => (pose.move === 'slide' ? c.onWall ?? 0 : (c.back ?? 0) + (pose.lean > 2 ? 1 : 0));

/** The body before anything is cut off or outlined. */
export function bodyOf(c: Creature, pose: Pose): Frame {
  const drawn = new Frame(), f = new Frame();
  c.build(drawn, pose);
  f.add(drawn, -backOf(c, pose));
  return f;
}

/** A moment without moving: what dying, winning and dancing start from. */
export const still = (c: Creature, move: Pose['move'], over: Partial<Pose> = {}): Pose => ({
  move, feet: [{ x: c.legs.stand[0], lift: 0 }, { x: c.legs.stand[1], lift: 0 }],
  bob: 0, stretch: 0, lean: 0, drag: 0, lift: 0, blink: false, dust: 0, clock: 0, distance: 0, speed: 0, rise: 0, thud: 0, leap: 0, glitch: 0, age: 0, ...over,
});

/** The finished picture. `shape` may bend the body first: then it is dancing. */
export function frameOf(c: Creature, pose: Pose, shape?: (f: Frame) => Frame): Frame {
  let f = bodyOf(c, pose);
  const inAir = pose.move === 'jump' || pose.move === 'fall' || pose.move === 'slide';
  tear(f, pose);
  if (shape) f = shape(f);
  // nobody gets hurt any more after winning or dying, so there they may spread out
  if (shape || (pose.move !== 'win' && pose.move !== 'hurt')) f.cut(FRONT, FRONT_ABOVE);
  if (!inAir) f.ground();
  f.outline(inAir ? 99 : undefined);
  // the feet kick up dust where they push
  if (pose.dust) for (let i = 0; i < 5; i++) {
    f.set(pose.feet[0].x - backOf(c, pose) - 1 - Math.floor(noise(pose.dust, i) * 4), 13 - Math.floor(noise(i, pose.dust) * 4), DUST);
  }
  return f;
}

/** Sliding is drawn with the wall ahead, whichever way the player looks. */
export const facingOf = (p: Readonly<PlayerState>): 1 | -1 => (p.sliding && !p.grounded && p.wall ? p.wall : p.facing);
