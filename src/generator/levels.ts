/** The big check, shared by the three levels-*.test.ts files so that they can run side by side. */
import { describe, expect, it } from 'vitest';
import { MAPS } from '../maps';
import { createWorld, stepWorld } from '../sim/world';
import { evolve, generate, solve } from './index';
import type { Level } from '../core/types';
import { faults } from './testing';

function expectGood(level: Level): void {
  expect(faults(level)).toEqual([]);
  const { solved, inputs } = solve(level);
  expect(solved, `${level.mapId}, seed ${level.seed}, difficulty ${level.difficulty} cannot be beaten`).toBe(true);
  const w = createWorld(level);
  for (const input of inputs) stepWorld(w, input);
  expect(w.player.finished).toBe(true);
}

export function checkLevels(difficulty: number, seeds: number): void {
  describe(`levels at difficulty ${difficulty}`, () => {
    for (const map of MAPS) it(map.id, { timeout: 60_000 }, () => {
      for (let seed = 1; seed <= seeds; seed++) {
        const level = generate({ map, seed, difficulty });
        expectGood(level);
        const harder = evolve(level, 'harder', seed), easier = evolve(level, 'easier', seed, { deaths: [{ x: 250, y: 290 }] });
        expectGood(harder);
        expectGood(easier);
        if (seed > 1) continue;
        expect(generate({ map, seed, difficulty })).toEqual(level);
        expect(evolve(level, 'harder', seed)).toEqual(harder);
      }
    });
  });
}
