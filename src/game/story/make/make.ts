import type { Level } from '../../../core/types';
import { generate, pack, solve } from '../../../generator';
import { mapById } from '../../../maps';
import type { Stage } from '../stage';
import { fastest } from './polish';
import { measure, type Measure } from './measure';

/** Making the levels of the story. Used by `tools/story.mjs`, never by the game. See docs/modes.md. */

export interface Candidate { map: string; nr: number; seed: number; level: Level; measure: Measure }

/** From the first world to the last, and through each world. The first level of a world takes a step back: it shows the machine. */
export function difficultyOf(world: number, worlds: number, nr: number, levels: number): number {
  const base = 0.1 + 0.5 * (worlds > 1 ? world / (worlds - 1) : 0), climb = 0.35 * (levels > 1 ? (nr - 1) / (levels - 1) : 0);
  return Math.round((nr === 1 ? base * 0.6 : base + climb) * 100) / 100;
}

export function candidate(map: string, nr: number, seed: number, difficulty: number): Candidate {
  const level = generate({ map: mapById(map), seed, difficulty });
  const found = measure(level, solve(level).inputs);
  if (nr === 1) {
    // it is there to show the machine, and nothing should draw attention away from it
    found.score += (found.machine === 'needed' ? 12 : found.machine === 'used' ? 6 : 0) - 1.5 * found.uses.length - 4 * found.teams;
    if (found.machine === 'no') found.boring.push('without the machine');
  }
  return { map, nr, seed, level, measure: found };
}

/** A candidate becomes a level of the story: its proof is the best run there is. */
export function stageOf(map: string, nr: number, name: string, level: Level, tries?: number): Stage {
  return { id: `${map}-${nr}`, name, level: { ...level, proof: pack(fastest(level, tries)) } };
}
