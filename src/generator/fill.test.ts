/** Bigger levels have more room than one way takes: what is empty gets something as well. */
import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import type { Level } from '../core/types';
import { mapById } from '../maps';
import { landmarksOf, pieceDef } from '../pieces';
import { Board } from './board';
import { empty, fill } from './fill';
import { generate, replay, solve } from './index';
import { unpack } from './tape';
import { faults } from './testing';
import { pickTheme } from './theme';

const OPTIONS = { difficulty: 0.4, margin: 2, most: 18, maxStates: 3600 };
/** A level that is won with the map's machine alone, so nearly all of it is empty. */
function bare(): { level: Level; inputs: ReturnType<typeof solve>['inputs'] } {
  const map = mapById('first-light');
  const level: Level = { mapId: map.id, seed: 1, difficulty: 0.4, start: map.starts[0]!, goal: map.goals[0]!, pieces: landmarksOf(map) };
  const { solved, inputs } = solve(level, { margin: 2 });
  expect(solved).toBe(true);
  return { level, inputs };
}

describe('filling a level', () => {
  it('puts something to stand on into the empty parts, and something to look out for', () => {
    const { level, inputs } = bare(), board = new Board(level), rng = new Rng(4), before = empty(board).length;
    const { steps, rest } = fill(board, pickTheme(rng, 0.4), rng, { inputs }, OPTIONS);
    expect(before).toBeGreaterThan(8);
    expect(empty(board).length).toBeLessThan(before - 3);
    expect(steps.length).toBeGreaterThan(3);
    expect(steps.every(p => pieceDef(p.type).role === 'support')).toBe(true);
    expect(rest.length).toBeGreaterThan(0);
    expect(level.pieces.length).toBeLessThanOrEqual(OPTIONS.most);
    expect(faults(level)).toEqual([]);
  });
  it('leaves the way as it was, and opens no much shorter one', () => {
    const { level, inputs } = bare(), rng = new Rng(9);
    fill(new Board(level), pickTheme(rng, 0.4), rng, { inputs }, OPTIONS);
    expect(replay(level, inputs, OPTIONS.margin)).toBeTruthy();
    expect(solve(level, { margin: 2, maxStates: OPTIONS.maxStates }).inputs.length).toBeGreaterThanOrEqual(inputs.length * 0.8);
  });
  it('does the same with the same numbers', () => {
    const twice = [0, 1].map(() => { const { level, inputs } = bare(), rng = new Rng(7); fill(new Board(level), pickTheme(rng, 0.4), rng, { inputs }, OPTIONS); return level; });
    expect(twice[0]).toEqual(twice[1]);
  });
  it('leaves alone what is full enough', () => {
    const { level, inputs } = bare(), rng = new Rng(3), before = JSON.stringify(level);
    expect(fill(new Board(level), pickTheme(rng, 0.4), rng, { inputs }, { ...OPTIONS, most: 2 })).toEqual({ steps: [], rest: [] });
    expect(JSON.stringify(level)).toBe(before);
  });
  it('is why new levels have plenty in them', () => {
    const counts = ['first-light', 'sugar-rush', 'low-tide', 'night-shift'].map((id, i) => {
      const level = generate({ map: mapById(id), seed: 40 + i, difficulty: 0.4 });
      expect(replay(level, unpack(level.proof!))).toBeTruthy();
      return level.pieces.length;
    });
    expect(counts.reduce((a, b) => a + b, 0) / counts.length).toBeGreaterThan(12);
  });
});
