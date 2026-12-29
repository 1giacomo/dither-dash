import { describe, expect, it } from 'vitest';
import type { Level, MapDef, Tile } from '../core/types';
import { evolve, generate, solve } from '../generator';
import { proceed } from '../generator/solve';
import { faults } from '../generator/testing';
import { calmStart } from '../generator/trouble';
import { landmarksOf, pieceDef } from '../pieces';
import { MAPS } from '.';

const bare = (map: MapDef, start: Tile, goal: Tile): Level => ({ mapId: map.id, seed: 1, difficulty: 0.5, start, goal, pieces: landmarksOf(map) });
/** What the map brought along, without the numbers, which are dealt out anew for every level. */
const own = (level: Level) => level.pieces.filter(p => pieceDef(p.type).home).map(({ id: _, ...rest }) => JSON.stringify(rest)).sort();

/** Checks what every map brings along. Split over a few test files, so that they run side by side. */
export const checkMachines = (part: number, of: number): void => MAPS.filter((_, i) => i % of === part).forEach(map => describe(`the machine on ${map.name}`, { timeout: 60_000 }, () => {
  it('fits: on the screen, clear of the ground and of every start and goal, and harmless to begin with', () => {
    for (const start of map.starts) for (const goal of map.goals) {
      const level = bare(map, start, goal);
      expect(faults(level), `${start.col},${start.row} to ${goal.col},${goal.row}`).toEqual([]);
      expect(calmStart(level), `${start.col},${start.row}`).toBe(true);
    }
  });
  it('can be used without any help from at least one start', () => {
    const gets = map.starts.some(start => {
      const level = bare(map, start, map.goals[0]!), marks = level.pieces;
      return marks.some(m => proceed(level, [], {
        tile: { col: m.col, row: Math.max(0, m.row - 1) },
        there: (_, on) => on === m.id,
      }, { maxStates: 4000 }).solved) || solve(level).solved;
    });
    expect(gets).toBe(true);
  });
  it('is part of every level: new ones, harder ones and easier ones', () => {
    const wanted = own(bare(map, map.starts[0]!, map.goals[0]!));
    expect(wanted.length).toBeGreaterThan(0);
    for (const difficulty of [0.1, 0.8]) expect(own(generate({ map, seed: 7, difficulty }))).toEqual(wanted);
    const level = generate({ map, seed: 3, difficulty: 0.4 });
    for (const how of ['harder', 'easier'] as const) {
      const next = evolve(level, how, 2);
      expect(own(next), how).toEqual(wanted);
      expect(faults(next), how).toEqual([]);
    }
  });
}));
