import { STEP } from '../../core/constants';
import type { Level, PlayerState, Vec, View } from '../../core/types';
import type { Creature } from '../../characters/creature';
import type { Way } from './often';

type G = CanvasRenderingContext2D;

/**
 * Somebody to be met in one level. Lives outside the simulation: it looks at
 * the player and never changes anything, so a level plays out the same way
 * with and without it.
 */
export interface Encounter {
  readonly way: Way;
  readonly who: Creature;
  /** A try begins, or they turn up in one that has begun already, `from` ticks ago. */
  restart(from?: number): void;
  /** Once per tick, after the simulation. `tick` counts from the start of the try. */
  step(player: Readonly<PlayerState>, tick: number): void;
  /** Whoever wins right now takes them along. */
  readonly near: boolean;
  /** Not to be had any more in this try, and not in the next one. */
  readonly gone: boolean;
  /** The player died. True = it is still there in the next try. */
  died(): boolean;
  /** Drawn on the scenery, behind the level. */
  behind?(g: G, view: View): void;
  /** Drawn on top of the level. */
  front?(g: G, view: View): void;
}

/** What it takes to set one up. */
export interface Setting {
  level: Level;
  who: Creature;
  /** Where it is proven that one can get to: the top left corner of somebody standing there. */
  place: Vec;
  /** Seconds a good run takes. */
  seconds: number;
  /** Say in a few words what this is about. */
  explain: boolean;
}

export const ticks = (seconds: number): number => Math.round(seconds / STEP);
