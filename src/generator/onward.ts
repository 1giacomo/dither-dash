import type { Level } from '../core/types';
import { proceed, replay } from './solve';
import { unpack } from './tape';

/** Few enough that an answer comes while the player still looks at a fall, or soon after. */
const STATES = 6000;

/**
 * Somebody has run like this (`tape`, from the start). From which of these ticks
 * can one still get to the goal? The first one of the list, null = from none:
 * they may have been in a pit already, or what they needed is gone by then.
 */
export function onward(level: Level, tape: readonly number[], ticks: readonly number[], maxStates = STATES): number | null {
  const keys = unpack(tape);
  for (const tick of ticks) {
    const found = proceed(level, keys.slice(0, tick), null, { maxStates });
    if (found.solved && replay(level, found.inputs)) return tick;
  }
  return null;
}
