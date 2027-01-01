import { describe, expect, it } from 'vitest';
import { solve } from '../generator';
import { landmarksOf } from '../pieces';
import { mapById } from '.';

/** Here the machine carries you far, and it would be dull if that were all there is to do. */
describe('the machine alone never gets you to the flag', () => {
  for (const id of ['grand-hotel', 'laundry-day', 'low-tide', 'do-not-wake']) it(id, () => {
    const map = mapById(id);
    for (const start of map.starts) for (const goal of map.goals) {
      const level = { mapId: id, seed: 1, difficulty: 0.5, start, goal, pieces: landmarksOf(map) };
      expect(solve(level, { maxStates: 4000 }).solved, `${start.col},${start.row} to ${goal.col},${goal.row}`).toBe(false);
    }
  });
});
