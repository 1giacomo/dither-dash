/** The big check, shared by the levels-*.test.ts files so that they can run side by side. */
import { describe, expect, it } from 'vitest';
import { MAPS } from '../maps';
import { createWorld, stepWorld } from '../sim/world';
import { evolve, generate, solve } from './index';
import { HEIGHT, WIDTH } from '../core/constants';
import type { Level } from '../core/types';
import { faults } from './testing';
import { canClimb, climbs } from './walls';

function expectGood(level: Level): void {
  expect(faults(level)).toEqual([]);
  const { solved, inputs } = solve(level);
  expect(solved, `${level.mapId}, seed ${level.seed}, difficulty ${level.difficulty} cannot be beaten`).toBe(true);
  const w = createWorld(level);
  for (const input of inputs) stepWorld(w, input);
  expect(w.player.finished).toBe(true);
}

/** How often the winning run jumps off a wall. */
export function wallJumps(level: Level): number {
  const w = createWorld(level);
  let n = 0;
  for (const input of solve(level).inputs) n += stepWorld(w, input).filter(e => e.type === 'walljump').length;
  return n;
}

/** `part` of `of`: the maps are shared out between files, so that they can be checked side by side. */
export function checkLevels(difficulty: number, seeds: number, part = 0, of = 1): void {
  describe(`levels at difficulty ${difficulty}, part ${part + 1}`, () => {
    for (const map of MAPS.filter((_, i) => i % of === part)) it(map.id, () => {
      for (let seed = 1; seed <= seeds; seed++) {
        const level = generate({ map, seed, difficulty });
        expectGood(level);
        if (canClimb && !climbs(difficulty)) expect(solve(level, { walls: false }).solved, `seed ${seed} asks for a wall jump`).toBe(true);
        const harder = evolve(level, 'harder', seed), easier = evolve(level, 'easier', seed, { deaths: [{ x: WIDTH * 0.45, y: HEIGHT - 20 }] });
        expectGood(harder);
        expectGood(easier);
        if (seed > 1) continue;
        expect(generate({ map, seed, difficulty })).toEqual(level);
        expect(evolve(level, 'harder', seed)).toEqual(harder);
      }
    });
  });
}
