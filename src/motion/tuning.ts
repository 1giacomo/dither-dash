import { TILE } from '../core/constants';

/**
 * How the player moves. The level generator reads these numbers to know which
 * gaps can be jumped, so a change here changes the levels too.
 */
const JUMP_HEIGHT = 3.3 * TILE;     // highest point of a full jump
const TIME_TO_TOP = 0.36;           // seconds to get there, not counting the hang
const HANG = 30, HANG_GRAVITY = 0.5;
const GRAVITY = (2 * JUMP_HEIGHT) / TIME_TO_TOP ** 2;

export const TUNING = {
  walk: 6 * TILE,                   // px/s
  run: 9.5 * TILE,

  // on the ground, px/s². All of it is multiplied by the ground's grip
  groundAccel: 1700,                // speeding up: 0.09 s to a full run
  groundStop: 1700,                 // letting go
  groundTurn: 2700,                 // turning round: 0.15 s from a full run to a full run the other way
  groundDrag: 500,                  // still holding the key, but faster than one can run
  standFirm: 200,                   // weaker sideways forces don't move somebody who stands still
  wade: 0.015,                      // s, a sideways force changes the speed one can reach by force × this

  // in the air, px/s²
  airAccel: 1100,
  airStop: 800,                     // letting go
  airTurn: 1800,
  airDrag: 200,                     // slower brake for speed that came from somewhere else: boosts, platforms
  windTime: 0.3,                    // s, a steady sideways force ends up at force × this

  gravity: GRAVITY,
  /** Launch speed: exactly enough for JUMP_HEIGHT with the hang included. */
  jump: Math.sqrt(2 * GRAVITY * JUMP_HEIGHT - HANG ** 2 * (1 / HANG_GRAVITY - 1)),
  fallGravity: 1.5,                 // × gravity on the way down
  hang: HANG,                       // px/s, slower than this while holding jump = the top of the arc
  hangGravity: HANG_GRAVITY,        // × gravity there
  jumpPush: 40,                     // px/s, a jump also leaps a little in the direction held
  jumpCut: 0.45,                    // speed kept when jump is let go early
  maxFall: 22 * TILE,
  maxLift: 10 * TILE,               // most upward speed a jump takes over from a rising platform
  liftKeep: 0.1,                    // s, a platform that has just stopped still gives its speed to a jump
  drop: 60,                         // px/s, start of a drop through a one-way platform
  coyote: 0.09,                     // s, can still jump after leaving an edge
  buffer: 0.11,                     // s, a jump pressed too early is remembered

  wallReach: 3,                     // px, a wall this near can be jumped off
  wallCoyote: 0.14,                 // s, can still jump off after leaving it
  wallJumpX: 160,                   // px/s, away from the wall
  wallJumpRunX: 200,                // the same while holding run
  wallJumpY: 230,                   // px/s, upwards
  wallClimb: 1.2 * TILE,            // px won per jump one can count on when climbing a single wall, without perfect timing
  kickTime: 0.12,                   // s after it in which steering back is weaker
  kickSteer: 700,                   // px/s², how much weaker
  wallSlide: 48,                    // px/s, divided by the wall's grip
  wallSlideFast: 150,               // the same while holding down
  wallSlideHeld: 14,                // the same while still holding jump from before
  wallBrake: 2600,                  // px/s², how fast a wall slows a fall down to that

  // from one wall across to another: always arrives near the top of the arc, whatever the distance
  leapMin: 0.2, leapMax: 0.38,      // s, the time it takes
  leapNear: 12, leapFar: 6 * TILE,  // px between the player and the other wall
  leapCut: 0.8,                     // speed kept when jump is let go early
  leapBuffer: 0.2,                  // s, a jump pressed before arriving is remembered for longer
  lateSwap: 0.3,                    // s after a wall jump in which changing the key still makes it a leap
  leapSlack: 0.12, lateSlack: 0.25, // s, it may take this much longer than planned
  turnEarly: 0.12,                  // s before arriving in which turning back is meant for the jump after it
  cling: 0.27,                      // s, the other wall holds on although the old key still pulls away
  clingEarly: 0.08,                 // the same for a key pressed just before arriving

  corner: 4,                        // px, how far a jump slips sideways around a ceiling edge
  lip: 3,                           // px, steps this small don't stop anybody
  bumpKeep: 0.07,                   // s, speed lost at a wall comes back if the wall ends this soon
  stair: 6,                         // px, the same between boxes of one piece (tilted platforms)
} as const;

/** Highest point of an arc that starts at this speed, with jump held. */
const peak = (launch: number): number =>
  (launch ** 2 + TUNING.hang ** 2 * (1 / TUNING.hangGravity - 1)) / (2 * TUNING.gravity);

/** Seconds until such an arc comes down to `rise` px above its start. null = never gets that high. */
function flight(launch: number, rise: number): number | null {
  const T = TUNING, slow = T.gravity * T.hangGravity, fast = T.gravity * T.fallGravity, top = peak(launch);
  if (rise > top + 1e-9) return null;
  const up = (launch - T.hang) / T.gravity + T.hang / slow;
  let drop = Math.max(0, top - rise);
  // down again: hang, then speeding up, then at full speed
  const hang = T.hang ** 2 / (2 * slow);
  if (drop <= hang) return up + Math.sqrt((2 * drop) / slow);
  drop -= hang;
  const speedUp = (T.maxFall ** 2 - T.hang ** 2) / (2 * fast);
  const down = drop <= speedUp
    ? (Math.sqrt(T.hang ** 2 + 2 * fast * drop) - T.hang) / fast
    : (T.maxFall - T.hang) / fast + (drop - speedUp) / T.maxFall;
  return up + T.hang / slow + down;
}

/** Distance in the air while holding a direction: extra speed at the start fades. */
function glide(time: number, start: number, top: number): number {
  const fade = Math.min(time, Math.max(0, start - top) / TUNING.airDrag);
  return top * time + Math.max(0, start - top) * fade - (TUNING.airDrag * fade * fade) / 2;
}

/** Seconds in the air for a full jump that lands `rise` px higher (negative = lower). null = too high. */
export const airTime = (rise: number): number | null => flight(TUNING.jump, rise);

/** Furthest horizontal distance in px of a full jump. null = too high to reach. */
export function jumpReach(rise: number, running: boolean): number | null {
  const t = airTime(rise), top = running ? TUNING.run : TUNING.walk;
  return t === null ? null : glide(t, top + TUNING.jumpPush, top);
}

/** Highest point of one wall jump, in px above where it started. */
export const wallJumpHeight = (): number => peak(TUNING.wallJumpY);

/**
 * Furthest distance in px from the wall that one wall jump gets, landing `rise` px
 * higher (negative = lower) while steering away from it. null = too high to reach.
 */
export function wallJumpReach(rise: number, running: boolean): number | null {
  const t = flight(TUNING.wallJumpY, rise);
  return t === null ? null : glide(t, running ? TUNING.wallJumpRunX : TUNING.wallJumpX, running ? TUNING.run : TUNING.walk);
}
