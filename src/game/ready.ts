import type { InputFrame, Level } from '../core/types';
import { replay } from '../generator/solve';
import { unpack } from '../generator/tape';
import { mapById, worldOf } from '../maps';
import { lessonLevel, LESSONS } from '../maps/lessons';
import data from './ready.json';

/**
 * Levels that are there at once, with the run that beats them: for the title,
 * which plays them, and for the first round of a new run. The engine built them
 * ahead of time. After a change to the maps, the pieces or the movement, build
 * them again with `npm run levels`. A test says when that is needed.
 */
export const READY = data as unknown as { lessons: number[][]; levels: Level[] };

/** The keys that beat a level, or null when it does not work (any more) or carries none. */
export function winning(level: Level): InputFrame[] | null {
  try {
    mapById(level.mapId);
    const inputs = level.proof?.length ? unpack(level.proof) : null;
    return inputs && replay(level, inputs) ? inputs : null;
  } catch { return null; } // a map or a piece that is gone
}

/** The lessons, in their order. */
export const lessonLevels = (): Level[] => LESSONS.map((lesson, i) => ({ ...lessonLevel(lesson), proof: READY.lessons[i] ?? [] }));

/**
 * Gentle levels in a new order each time, those on this map first. Never empty
 * as long as the file fits the game: one that does not work is left out.
 */
export function readyLevels(mapId: string | null = null, random = Math.random): Level[] {
  const order = READY.levels.map(level => ({ level, at: random() - (worldOf(level.mapId) === mapId ? 1 : 0) })).sort((a, b) => a.at - b.at);
  return order.map(o => o.level);
}
