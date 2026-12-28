import { TILE } from '../core/constants';

/**
 * How the player moves. The level generator reads these numbers to know which
 * gaps can be jumped, so a change here changes the levels too.
 */
const JUMP_HEIGHT = 3.3 * TILE;     // highest point of a full jump
const TIME_TO_TOP = 0.36;           // seconds to get there

export const TUNING = {
  walk: 6 * TILE,                   // px/s
  run: 9.5 * TILE,
  groundAccel: 1100,                // px/s², speeding up
  groundStop: 1500,                 // letting go or turning round
  airAccel: 800,
  airStop: 350,
  gravity: (2 * JUMP_HEIGHT) / TIME_TO_TOP ** 2,
  jump: (2 * JUMP_HEIGHT) / TIME_TO_TOP,   // launch speed
  fallGravity: 1.5,                 // × gravity on the way down
  jumpCut: 0.45,                    // speed kept when jump is let go early
  maxFall: 22 * TILE,
  coyote: 0.09,                     // s, can still jump after leaving an edge
  buffer: 0.11,                     // s, a jump pressed too early is remembered
} as const;

/** Seconds in the air for a full jump that lands `rise` px higher (negative = lower). null = too high. */
export function airTime(rise: number): number | null {
  if (rise > JUMP_HEIGHT) return null;
  const drop = JUMP_HEIGHT - rise, g = TUNING.gravity * TUNING.fallGravity;
  const toMax = TUNING.maxFall / g, fast = (g * toMax * toMax) / 2;
  const down = drop <= fast ? Math.sqrt((2 * drop) / g) : toMax + (drop - fast) / TUNING.maxFall;
  return TIME_TO_TOP + down;
}

/** Furthest horizontal distance in px of a full jump. null = too high to reach. */
export function jumpReach(rise: number, running: boolean): number | null {
  const t = airTime(rise);
  return t === null ? null : t * (running ? TUNING.run : TUNING.walk);
}
