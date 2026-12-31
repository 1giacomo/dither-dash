import { describe, expect, it } from 'vitest';
import type { Level, MapDef, Tile } from '../core/types';
import { evolve, generate, solve } from '../generator';
import { proceed } from '../generator/solve';
import { faults } from '../generator/testing';
import { calmStart } from '../generator/trouble';
import { landmarksOf, occupied, pieceDef } from '../pieces';
import { allShapes, mapById, MAPS } from '.';
import { explore } from './climber';

const bare = (map: MapDef, start: Tile, goal: Tile, short = false): Level => ({ mapId: map.id, seed: 1, difficulty: 0.5, start, goal, pieces: landmarksOf(map, short) });
/** What the map brought along, without the numbers, which are dealt out anew for every level. */
const own = (level: Level) => level.pieces.filter(p => pieceDef(p.type).home).map(({ id: _, ...rest }) => JSON.stringify(rest)).sort();

/** What has to be true for every way a map can be laid out. */
function works(map: MapDef): void {
  it('fits: on the screen, clear of the ground and of every start and goal, and harmless to begin with', () => {
    for (const start of map.starts) for (const goal of map.goals) {
      for (const short of [false, true]) {
        const level = bare(map, start, goal, short);
        expect(faults(level), `${start.col},${start.row} to ${goal.col},${goal.row}`).toEqual([]);
        expect(calmStart(level), `${start.col},${start.row}`).toBe(true);
      }
    }
  });
  if (map.landmarks?.some(l => l.short)) it('leaves something to do on its shorter shift', () => {
    const alone = map.starts.flatMap(start => map.goals.map(goal => solve(bare(map, start, goal, true), { maxStates: 4000 }).solved));
    expect(alone).toContain(false);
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
}

/** Checks what every map brings along. Split over a few test files, so that they run side by side. */
export const checkMachines = (part: number, of: number): void => MAPS.filter((_, i) => i % of === part).forEach(map => describe(`the machine on ${map.name}`, () => {
  works(map);
  it('stays when a level gets easier, also where somebody died in it', () => {
    const level = generate({ map, seed: 3, difficulty: 0.4 }), wanted = own(level);
    const deaths = level.pieces.filter(p => pieceDef(p.type).home).flatMap(p => occupied(p)).map(o => ({ x: o.x + o.w / 2, y: o.y + 4 }));
    expect(own(evolve(level, 'easier', 5, { deaths }))).toEqual(wanted);
    // nothing in the generator's way: it has to repair this one first
    const broken = { ...level, pieces: level.pieces.filter(p => pieceDef(p.type).home) };
    delete broken.proof; delete broken.teams;
    expect(own(evolve(broken, 'easier', 5))).toEqual(wanted);
  });
  it('is part of every level: new ones, harder ones and easier ones', () => {
    const either = (level: Level) => { const m = mapById(level.mapId); return [false, true].map(s => own(bare(m, m.starts[0]!, m.goals[0]!, s))); };
    for (const difficulty of [0.1, 0.8]) { const level = generate({ map, seed: 7, difficulty }); expect(either(level)).toContainEqual(own(level)); }
    const level = generate({ map, seed: 3, difficulty: 0.4 }), wanted = own(level);
    expect(wanted.length).toBeGreaterThan(0);
    expect(either(level)).toContainEqual(wanted);
    for (const how of ['harder', 'easier'] as const) {
      const next = evolve(level, how, 2);
      expect(own(next), how).toEqual(wanted);
      expect(faults(next), how).toEqual([]);
    }
  });
}));

/** The other shapes of the maps that are made of parts: each of them has to be as good as a map drawn by hand. */
export const checkShapes = (id: string): void => allShapes(mapById(id)).slice(1).forEach(map => describe(map.id, () => {
  works(map);
  it('is beaten without the engine by nobody, not even by climbing', () => {
    for (const s of map.starts) expect([...explore(map, s)], `goals reached from ${s.col},${s.row}`).toEqual([]);
  });
  it('makes good levels', () => {
    for (const difficulty of [0.2, 0.7]) {
      const level = generate({ map, seed: 5, difficulty });
      expect(level.mapId).toBe(map.id);
      expect(faults(level)).toEqual([]);
      expect(solve(level).solved).toBe(true);
    }
  });
}));
