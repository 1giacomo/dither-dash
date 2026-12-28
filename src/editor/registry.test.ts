import { describe, expect, it } from 'vitest';
import { COLS, ROWS } from '../core/constants';
import { inGrid } from '../core/geometry';
import type { Level, Piece } from '../core/types';
import { generate } from '../generator';
import { MAPS } from '../maps';
import { PIECES } from '../pieces';
import { createWorld } from '../sim/world';
import { problems, standable } from './check';
import { limits, placed, resized, rotated, swapped } from './edit';
import { parseLevel } from './saves';

/** The editor against whatever pieces and maps the game has right now. */
const empty = (mapId = MAPS[0]!.id): Level => ({ mapId, seed: 1, difficulty: 0.5, start: MAPS[0]!.starts[0]!, goal: MAPS[0]!.goals[0]!, pieces: [] });
function expectFits(p: Piece) {
  const { min, max } = limits(PIECES.find(d => d.type === p.type)!, p.rot);
  expect(inGrid(p.col, p.row) && inGrid(p.col + p.cols - 1, p.row + p.rows - 1), JSON.stringify(p)).toBe(true);
  expect(p.cols >= min.cols && p.cols <= max.cols && p.rows >= min.rows && p.rows <= max.rows, JSON.stringify(p)).toBe(true);
}

describe('every piece can be edited', () => {
  for (const def of PIECES) it(def.type, () => {
    let { level, id } = placed(empty(), def.type, { x: 256, y: 144 });
    for (let i = 0; i < 5; i++) {
      expectFits(level.pieces[0]!);
      for (const side of [-1, 1] as const) for (const to of [0, 9999]) expectFits(resized(level, id, { x: side, y: side }, { x: to, y: to }).pieces[0]!);
      expect(parseLevel(JSON.stringify(level))).toEqual({ level, fixed: 0 });
      createWorld(level);
      level = rotated(level, id, 1);
    }
    for (const other of PIECES.filter(d => d.role === def.role)) expectFits(swapped(level, id, other.type).pieces[0]!);
  });
});

describe('every map', () => {
  for (const map of MAPS) it(`${map.name}: its starts and goals count as ground, and copies load again`, () => {
    const key = (t: { col: number; row: number }) => t.row * COLS + t.col, nowhere = { col: -9, row: -9 };
    const bare = { ...empty(map.id), start: nowhere, goal: nowhere }, spots = new Set(standable(bare, 'start').map(key));
    for (const t of [...map.starts, ...map.goals]) expect(spots.has(key(t)), JSON.stringify(t)).toBe(true);
    expect(spots.size).toBeLessThan(COLS * ROWS);
    const text = JSON.stringify(generate({ map, seed: 5, difficulty: 0.6 }));
    expect(parseLevel(text)).toEqual({ level: JSON.parse(text), fixed: 0 });
    problems(JSON.parse(text));
  }, 30_000);
});
