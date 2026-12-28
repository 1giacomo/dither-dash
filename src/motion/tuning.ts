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
  groundAccel: 1100,                // speeding up
  groundStop: 1500,                 // letting go
  groundTurn: 2400,                 // turning round
  groundDrag: 500,                  // still holding the key, but faster than one can run
  standFirm: 200,                   // weaker sideways forces don't move somebody who stands still

  // in the air, px/s²
  airAccel: 800,
  airStop: 600,                     // letting go
  airTurn: 1400,
  airDrag: 200,                     // slower brake for speed that came from somewhere else: boosts, platforms
  windTime: 0.3,                    // s, a steady sideways force ends up at force × this

  gravity: GRAVITY,
  /** Launch speed: exactly enough for JUMP_HEIGHT with the hang included. */
  jump: Math.sqrt(2 * GRAVITY * JUMP_HEIGHT - HANG ** 2 * (1 / HANG_GRAVITY - 1)),
  fallGravity: 1.5,                 // × gravity on the way down
  hang: HANG,                       // px/s, slower than this while holding jump = the top of the arc
  hangGravity: HANG_GRAVITY,        // × gravity there
  jumpCut: 0.45,                    // speed kept when jump is let go early
  maxFall: 22 * TILE,
  maxLift: 10 * TILE,               // most upward speed a jump takes over from a rising platform
  drop: 60,                         // px/s, start of a drop through a one-way platform
  coyote: 0.09,                     // s, can still jump after leaving an edge
  buffer: 0.11,                     // s, a jump pressed too early is remembered

  corner: 4,                        // px, how far a jump slips sideways around a ceiling edge
  lip: 3,                           // px, steps this small don't stop anybody
  stair: 6,                         // px, the same between boxes of one piece (tilted platforms)
} as const;

/** Seconds in the air for a full jump that lands `rise` px higher (negative = lower). null = too high. */
export function airTime(rise: number): number | null {
  if (rise > JUMP_HEIGHT) return null;
  const T = TUNING, slow = T.gravity * T.hangGravity, fast = T.gravity * T.fallGravity;
  const up = (T.jump - T.hang) / T.gravity + T.hang / slow;
  let drop = JUMP_HEIGHT - rise;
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

/** Furthest horizontal distance in px of a full jump. null = too high to reach. */
export function jumpReach(rise: number, running: boolean): number | null {
  const t = airTime(rise);
  return t === null ? null : t * (running ? TUNING.run : TUNING.walk);
}
