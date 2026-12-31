/** What makes the second version of the engine: pieces that only work together, and ways that get closed. */
import { describe, expect, it } from 'vitest';
import type { InputFrame, Level } from '../core/types';
import { mapById, MAPS } from '../maps';
import { pieceDef } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import { isOpen, type Way } from './block';
import { evolve, generate, pack, replay, solve } from './index';
import { faults } from './testing';
import { leads } from './theme';
import { sameWay } from './ways';

const without = (level: Level, id: number): Level => ({ ...level, pieces: level.pieces.filter(p => p.id !== id) });
/** What the game would remember of this run. */
function wayOf(level: Level, inputs: readonly InputFrame[]): Way {
  const w = createWorld(level), used = new Set<number>(), path = [];
  for (const input of inputs) {
    stepWorld(w, input);
    path.push({ x: w.player.x, y: w.player.y });
    if (w.player.grounded && w.player.groundPiece) used.add(w.player.groundPiece);
  }
  return { path, used: [...used], keys: pack(inputs) };
}

// A power-up may well help around them: it is a bonus. The limits leave room for a busy computer
describe('pieces that work together', () => {
  // the aliens go nearly all the way by themselves, so there are fewer of these: from a seed that has some
  for (const [id, first] of [['first-light', 1], ['last-fragments', 1], ['insert-coin', 5], ['neon-roofs', 1]] as const) {
    it(`cannot be left out: ${id}`, () => {
      let teams = 0;
      for (let seed = first; seed < first + 4; seed++) {
        const level = generate({ map: mapById(id), seed, difficulty: 0.5 });
        expect(solve(level).solved).toBe(true);
        for (const team of level.teams ?? []) {
          teams++;
          for (const member of team) {
            expect(pieceDef(level.pieces.find(p => p.id === member)!.type).role).toBe('gadget');
            expect(solve(without(level, member), { powers: false, maxStates: 3000 }).solved, `seed ${seed}: works without piece ${member}`).toBe(false);
          }
        }
      }
      expect(teams).toBeGreaterThan(0);
    });
  }
  // one test per map, so that a failure says which one
  describe('portals are always the way on', () => {
    let portals = 0;
    it.each(MAPS.map(m => [m.id, m] as const))('%s', (id, map) => {
      const level = generate({ map, seed: 5, difficulty: 0.6 });
      for (const p of level.pieces.filter(p => leads(pieceDef(p.type)))) {
        portals++;
        expect(solve(without(level, p.id), { powers: false, maxStates: 400 }).solved, `${id}: the portal can be ignored`).toBe(false);
      }
    });
    // one level in seven or so has one: where the levels above have none, look on until there is one
    it('and there are some', () => {
      for (let seed = 6; !portals && seed < 46; seed++) {
        const level = generate({ map: MAPS[seed % MAPS.length]!, seed, difficulty: 0.6 });
        portals += level.pieces.filter(p => leads(pieceDef(p.type))).length;
      }
      expect(portals).toBeGreaterThan(0);
    });
  });
});

describe('a way the player always takes', () => {
  it('gets closed, and another one stays open', () => {
    let closed = 0;
    const maps = ['sugar-rush', 'cloud-nine', 'first-snow', 'last-fragments', 'pyramids', 'neon-roofs'];
    for (const id of maps) {
      const level = generate({ map: mapById(id), seed: 701, difficulty: 0.5 }), way = wayOf(level, solve(level).inputs);
      const next = evolve(level, 'harder', 1, { close: way });
      expect(faults(next)).toEqual([]);
      const run = solve(next);
      expect(run.solved).toBe(true);
      if (!next.closed) continue;
      closed++;
      expect(isOpen(next, way)).toBe(false);
      expect(sameWay(run.path, way.path) && replay(next, solve(level).inputs) !== null).toBe(false);
    }
    expect(closed).toBeGreaterThanOrEqual(3);
  });
  it('is the same answer every time', () => {
    const level = generate({ map: mapById('cloud-nine'), seed: 701, difficulty: 0.5 }), close = wayOf(level, solve(level).inputs);
    expect(evolve(level, 'harder', 1, { close })).toEqual(evolve(level, 'harder', 1, { close }));
  });
});

describe('a proof with wall jumps', () => {
  const jumps = (level: Level, inputs: readonly InputFrame[]) => {
    const w = createWorld(level);
    return inputs.reduce((n, input) => n + stepWorld(w, input).filter(e => e.type === 'walljump').length, 0);
  };
  describe('does not sneak them into a run that must do without', () => {
    let checked = 0;
    it.each(MAPS.map(m => [m.id, m] as const))('%s', (_, map) => {
      for (let seed = 1; seed <= 2; seed++) {
        const level = generate({ map, seed, difficulty: 0.9 }), proof = solve(level).inputs;
        if (!jumps(level, proof)) continue;
        checked++;
        const plain = solve(level, { walls: false, maxStates: 1500 });
        if (plain.solved) expect(jumps(level, plain.inputs)).toBe(0);
      }
    });
    it('and some of them use the walls', () => expect(checked).toBeGreaterThan(0));
  });
});
