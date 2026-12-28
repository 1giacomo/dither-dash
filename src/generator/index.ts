import { COLS } from '../core/constants';
import { Rng } from '../core/rng';
import type { GenerateOptions, Level, SolveResult } from '../core/types';
import { baseAt } from '../maps';
import { makePiece } from '../pieces';

/** First working version: a row of platforms and a few spikes. No guarantees yet. */
export function generate({ map, seed, difficulty }: GenerateOptions): Level {
  const rng = new Rng(seed), start = rng.pick(map.starts), goal = rng.pick(map.goals);
  const level: Level = { mapId: map.id, seed, difficulty, start, goal, pieces: [] };
  const empty = (col: number, row: number) => baseAt(map, col, row) === '.';
  for (let col = 7; col < COLS - 8; col += rng.int(4, 5)) {
    const row = rng.int(9, 13);
    if (empty(col, row)) level.pieces.push(makePiece(rng.pick(['platform.plain', 'block.single']), level.pieces.length + 1, col, row));
  }
  return level;
}

/** The same scenario, one step harder or easier. */
export function evolve(level: Level, _direction: 'harder' | 'easier', _seed: number): Level {
  return structuredClone(level);
}

/** Can the level be beaten? Tries it with the real physics. */
export function solve(_level: Level, _options: { maxStates?: number } = {}): SolveResult {
  return { solved: false, inputs: [], path: [], explored: 0 };
}
