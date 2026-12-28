import type { PlayerState, View } from '../core/types';

export type Move = 'idle' | 'walk' | 'run' | 'skid' | 'jump' | 'fall' | 'win' | 'hurt';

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
  /** Skidding: a number that changes on the way, to scatter the dust with. 0 = no dust. */
  dust: number;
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
export function poseOf(p: Readonly<PlayerState>, view: View, legs: Legs, offset = 0): Pose {
  const move = moveOf(p), time = view.time + offset, clock = view.calm ? 0 : time;
  const speed = p.vx * p.facing;
  const blinkAt = mod(time, 4.1);
  const pose: Pose = {
    move, clock,
    feet: [{ x: legs.stand[0], lift: 0 }, { x: legs.stand[1], lift: 0 }],
    bob: 0, stretch: 0, lean: 0,
    drag: clamp(Math.round(speed / 45), -3, 3), lift: 0, dust: 0,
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
      break;
    case 'fall': {
      const kick = mod(clock * 7, 2) < 1 ? 1 : 0;
      pose.feet = [{ x: legs.stand[0] - 1, lift: kick }, { x: legs.stand[1] + 1, lift: 1 - kick }];
      pose.lift = p.vy > 120 ? 2 : 1;
      break;
    }
    case 'win':
    case 'hurt':
      pose.drag = 0;
      pose.blink = false;
  }
  return pose;
}
