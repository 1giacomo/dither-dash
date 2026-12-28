import type { PlayerState, View } from '../core/types';
import { TUNING } from '../motion/tuning';

export type Move = 'idle' | 'walk' | 'run' | 'skid' | 'jump' | 'fall' | 'slide' | 'win' | 'hurt';

/** How broken everybody is, unless told otherwise. Chosen by the user: at least 70 to 80 %. */
export const GLITCH = 0.75;

/** What PlayerState cannot tell. Everything has a sensible default. */
export interface Extra {
  /** 0 = whole, 1 = falling to pieces. */
  glitch: number;
  /** Seconds since dying or winning. */
  age: number;
}

/** A foot in the frame: its left pixel, and how far it is off the ground. */
export interface Foot { x: number; lift: number }

/** One moment, worked out from the player's state alone. Always looking right. */
export interface Pose {
  move: Move;
  /** Back foot first, so the front one is drawn over it. */
  feet: [Foot, Foot];
  /** Whole body up, in pixels. */
  bob: number;
  /** Rows the body gains (+) or loses (-). */
  stretch: number;
  /** How far the top tips forward. */
  lean: number;
  /** Loose parts (antenna, fur) trail this far behind, … */
  drag: number;
  /** … and get blown up (+) or pressed down (-) in the air. */
  lift: number;
  blink: boolean;
  /** Skidding or pushing off: a number that changes on the way, to scatter the dust with. 0 = no dust. */
  dust: number;
  /** Whole pixels travelled forward: everything that belongs to the steps follows this. */
  distance: number;
  /** Forward speed: 1 = running. */
  speed: number;
  /** Vertical speed: -1 = shooting up … 1 = falling fast. */
  rise: number;
  /** 1 at the moment of landing, 0 a quarter of a second later. */
  thud: number;
  /** 1 while pushing off a wall behind, fading to 0. Part of a jump. */
  leap: number;
  glitch: number;
  age: number;
  /** Seconds for decoration. Stands still in calm mode. */
  clock: number;
}

/** One way of moving the feet. Whole pixels, so a planted foot never slides. */
export interface Gait {
  /** Distance after which the same foot lands again. Even. */
  stride: number;
  /** Distance a foot stays planted. */
  stance: number;
  /** How high a foot is lifted on the way forward. */
  lift: number;
}
export interface Legs {
  walk: Gait; run: Gait;
  /** Where a foot lands. */
  front: number;
  /** Where the feet are when standing. */
  stand: [number, number];
}

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export function moveOf(p: Readonly<PlayerState>): Move {
  const speed = Math.abs(p.vx);
  if (p.dead) return 'hurt';
  if (p.finished) return 'win';
  if (p.sliding && !p.grounded) return 'slide';
  if (!p.grounded) return p.vy < 0 ? 'jump' : 'fall';
  if (speed < 12) return 'idle';
  if (p.vx * p.facing < 0) return 'skid';
  return (p.running && speed > 60) || speed > 120 ? 'run' : 'walk';
}

/** Where a foot is after `distance` whole pixels: planted and left behind, then swung forward. */
export function footAt(distance: number, gait: Gait, front: number): Foot {
  const at = mod(distance, gait.stride);
  if (at < gait.stance) return { x: front - at, lift: 0 };
  const t = (at - gait.stance + 1) / (gait.stride - gait.stance + 1);
  return { x: Math.round(front - gait.stance + t * gait.stance), lift: Math.max(1, Math.round(Math.sin(t * Math.PI) * gait.lift)) };
}

/** `offset` keeps characters next to each other from blinking and breathing together. */
export function poseOf(p: Readonly<PlayerState>, view: View, legs: Legs, offset = 0, extra: Partial<Extra> = {}): Pose {
  const move = moveOf(p), time = view.time + offset, clock = view.calm ? 0 : time;
  const speed = p.vx * p.facing;
  const blinkAt = mod(time, 4.1);
  const pose: Pose = {
    move, clock,
    feet: [{ x: legs.stand[0], lift: 0 }, { x: legs.stand[1], lift: 0 }],
    bob: 0, stretch: 0, lean: 0,
    drag: clamp(Math.round(speed / 45), -3, 3), lift: 0, dust: 0,
    distance: p.facing * Math.round(p.x), speed: clamp(speed / 152, -1, 1), rise: p.grounded ? 0 : clamp(p.vy / 260, -1, 1),
    thud: view.calm || !p.grounded ? 0 : clamp(1 - p.landed / 0.25, 0, 1),
    leap: p.grounded || !p.kick ? 0 : clamp(Math.abs(p.kick) / TUNING.kickTime, 0.2, 1),
    glitch: view.calm ? 0 : extra.glitch ?? GLITCH, age: extra.age ?? 0,
    blink: blinkAt < 0.12 || (blinkAt > 0.26 && blinkAt < 0.36),
  };
  switch (move) {
    case 'idle':
      pose.stretch = !view.calm && mod(time, 2.2) > 1.2 ? 1 : 0;
      pose.drag = 0;
      break;
    case 'walk':
    case 'run': {
      const gait = legs[move], distance = p.facing * Math.round(p.x);
      pose.feet = [footAt(distance + gait.stride / 2, gait, legs.front), footAt(distance, gait, legs.front)];
      const inAir = pose.feet.every(f => f.lift > 0);
      // up while the legs pass each other, or while no foot is down
      const half = mod(distance, gait.stride / 2);
      pose.bob = move === 'run' ? (inAir ? 1 : 0) : half >= gait.stride / 8 && half < (gait.stride * 3) / 8 ? 1 : 0;
      pose.lean = move === 'run' ? 3 : 1;
      break;
    }
    case 'skid':
      // already looking the new way, feet still going the old way
      pose.feet = [{ x: legs.stand[0] - 3, lift: 0 }, { x: legs.stand[1] - 2, lift: 0 }];
      pose.stretch = -1;
      pose.lean = 3;
      pose.dust = view.calm ? 0 : 1 + Math.abs(Math.round(p.x));
      break;
    case 'jump':
      pose.feet = [{ x: legs.stand[0] - 1, lift: 0 }, { x: legs.stand[1] + 1, lift: 2 }];
      pose.stretch = p.vy < -120 ? 1 : 0;
      pose.lean = speed > 40 ? 1 : 0;
      pose.lift = p.vy < -120 ? -2 : -1;
      if (pose.leap) {
        // away from the wall: both feet still against it, the head already gone
        pose.feet = [{ x: legs.stand[0] - 4, lift: 1 }, { x: legs.stand[1] - 5, lift: 4 }];
        pose.stretch = 0;
        pose.lean = 4;
        pose.drag = 3;
        pose.dust = view.calm || pose.leap < 0.5 ? 0 : 1 + Math.round(pose.leap * 20);
      } else if (p.wall === p.facing) pose.feet = [{ x: legs.stand[0] + 1, lift: 0 }, { x: legs.stand[1], lift: 4 }]; // climbing
      break;
    case 'fall': {
      const kick = mod(clock * 7, 2) < 1 ? 1 : 0;
      pose.feet = [{ x: legs.stand[0] - 1, lift: kick }, { x: legs.stand[1] + 1, lift: 1 - kick }];
      pose.lift = p.vy > 120 ? 2 : 1;
      break;
    }
    case 'slide':
      pose.drag = 0;
      pose.lift = 2;
      pose.feet = [{ x: legs.stand[0] + 3, lift: 0 }, { x: legs.stand[1] + 1, lift: 4 }];
      break;
    case 'win':
    case 'hurt':
      pose.drag = 0;
      pose.blink = false;
  }
  // knees give way after a landing
  if (pose.thud > 0.25 && move !== 'skid' && !p.dead && !p.finished) pose.stretch = pose.thud > 0.7 ? -2 : -1;
  return pose;
}
