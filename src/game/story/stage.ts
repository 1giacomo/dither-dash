import type { Level } from '../../core/types';

/** A level that is always the same, with a name and a place on the board. Plain data. */
export interface Stage {
  /** Never changes: times are kept under it. */
  id: string;
  name: string;
  /** Its `proof` is the best run of the engine: it shows that the level can be beaten, and is the first time to beat. */
  level: Level;
}

/** A run that won. */
export interface Run {
  ticks: number;
  /** The keys, see `src/generator/tape.ts`. Missing when it took too long to remember. */
  keys?: number[];
  /** Id of the character. */
  who?: string;
}

/** Ticks of a packed run, without playing it. */
export const ticksOf = (tape: readonly number[]): number => tape.reduce((n, v, i) => (i % 2 ? n + v : n), 0);

/** Tells levels apart: a time only counts for exactly the level it was run on. */
export function markOf({ mapId, start, goal, pieces }: Level): number {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify([mapId, start, goal, pieces])) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}
