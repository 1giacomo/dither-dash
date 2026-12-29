import type { Level } from '../core/types';
import { LESSONS, type Move } from '../maps/lessons';
import { LEVELS } from './golden';
import { winning } from './ready';
import { newRun, type Standing } from './rounds';
import { readTwist, type Twist } from './twist';

/** A run of Infinite as it is remembered between visits. Plain data. */
export interface Run extends Standing {
  /** The level it stopped at. null = that one does not work any more, take another. */
  level: Level | null;
  /** Lessons that are still to come after this level. */
  lessons: readonly Move[];
  /** Levels the golden pixel has been brought through. null = there is none. */
  golden?: number | null;
  /** What is odd about the level. */
  twist?: Twist | null;
}

const number = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && v >= min && v <= max ? v : null);

/**
 * What was remembered, as far as it still makes sense: anything can be in there,
 * and maps, pieces and the movement may have changed since. null = there is no run.
 */
export function readRun(value: unknown): Run | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<Record<keyof Run, unknown>>, round = number(v.round, 1, 1e6), difficulty = number(v.difficulty, 0, 1);
  if (round === null || difficulty === null) return null;
  const whole = Math.floor(round), it = v.level && typeof v.level === 'object' ? v.level as Level : null;
  const level = it && winning(it) ? it : null;
  return {
    round: whole, best: Math.max(whole, Math.floor(number(v.best, 1, 1e6) ?? 1)), record: v.record === true, difficulty,
    level, twist: readTwist(v.twist, level),
    lessons: Array.isArray(v.lessons) ? LESSONS.map(l => l.move).filter(m => (v.lessons as unknown[]).includes(m)) : [],
    golden: number(v.golden, 0, LEVELS - 1),
  };
}

/** The very first run: whichever lesson the title is showing, and then the others from the first one on. */
export const firstRun = (lesson: number): Run =>
  ({ ...newRun(), level: null, lessons: LESSONS.filter((_, i) => i !== lesson).map(l => l.move) });
/** Another run from round 1, by somebody who has played before. */
export const nextRun = (best: number): Run => ({ ...newRun(best), level: null, lessons: [] });
