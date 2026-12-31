import { COLS, ROWS } from '../core/constants';
import type { Level, MapDef } from '../core/types';
import { MAPS } from './layouts';

/**
 * Five short levels for the very first visit. Each one needs exactly one move
 * more than the one before, and says so without a word: by its shape, and with
 * the keys of that move drawn into it.
 *
 * They are not in MAPS, so nobody can choose them and the engine never builds on
 * them, but `mapById` knows them. Their shapes are worked out from COLS and ROWS,
 * so they fit a level of any size. lessons.test.ts proves that each one can be
 * beaten with its move, and not without it.
 */
export type Move = 'jump' | 'high' | 'run' | 'drop' | 'wall';
export interface Lesson { move: Move; map: MapDef; /** Where its keys are shown: the tile below them. */ sign: { col: number; row: number } }

/** Where the ground is: the first solid row. */
const GROUND = ROWS - 5, MID = COLS >> 1;

type Grid = string[][];
const fill = (grid: Grid, tile: string, col: number, row: number, cols: number, rows: number): void => {
  for (let r = row; r < row + rows; r++) for (let c = col; c < col + cols; c++) if (grid[r]?.[c] !== undefined) grid[r]![c] = tile;
};
/** Ground from one side to the other, and then what `shape` makes of it. */
function base(shape: (put: (tile: string, col: number, row: number, cols: number, rows: number) => void) => void): string[] {
  const grid: Grid = Array.from({ length: ROWS }, () => Array<string>(COLS).fill('.'));
  fill(grid, '#', 0, GROUND, COLS, ROWS - GROUND);
  shape((...box) => fill(grid, ...box));
  return grid.map(row => row.join(''));
}
/** A hole with black void at the bottom. */
const PIT = ROWS - GROUND - 1;

function lesson(move: Move, world: string, from: number, to: number, o: { up?: number; sign: number; signUp?: number; high?: number }, shape: Parameters<typeof base>[0]): Lesson {
  // a world that is gone some day is no reason to have no lesson
  const look = MAPS.find(m => m.id === world) ?? MAPS[0]!;
  return {
    move, sign: { col: o.sign, row: GROUND - 1 - (o.signUp ?? 0) },
    map: {
      id: `lesson-${move}`, name: look.name, theme: look.theme, backdrop: look.backdrop, scene: look.scene,
      base: base(shape),
      starts: [{ col: from, row: GROUND - 1 - (o.high ?? 0) }], goals: [{ col: to, row: GROUND - 1 - (o.up ?? 0) }],
    },
  };
}

export const LESSONS: readonly Lesson[] = [
  // a gap
  lesson('jump', 'first-light', MID - 8, MID + 8, { sign: MID - 5 }, put => {
    put('.', MID - 1, GROUND, 3, PIT);
    put('~', MID - 1, ROWS - 1, 3, 1);
  }),
  // two steps, each as high as a jump gets when the key is held
  lesson('high', 'pyramids', MID - 9, MID + 9, { up: 6, sign: MID - 5 }, put => {
    put('#', MID - 2, GROUND - 3, COLS, 3);
    put('#', MID + 4, GROUND - 6, COLS, 3);
  }),
  // a gap that is too wide for walking
  lesson('run', 'metro', MID - 11, MID + 9, { sign: MID - 8 }, put => {
    put('.', MID - 3, GROUND, 6, PIT);
    put('~', MID - 3, ROWS - 1, 6, 1);
  }),
  // a room without a door, but with a thin floor
  lesson('drop', 'happy-trees', MID - 5, MID + 9, { high: 5, sign: MID - 2, signUp: 5 }, put => {
    put('#', 0, 0, MID - 7, GROUND);
    put('#', MID + 1, 0, 3, GROUND - 3);
    put('=', MID - 7, GROUND - 5, 8, 1);
  }),
  // two walls
  lesson('wall', 'neon-roofs', MID - 6, MID + 9, { up: 8, sign: MID - 6 }, put => {
    put('#', 0, 0, MID - 8, GROUND);
    put('#', MID, GROUND - 8, COLS, 8);
    put('#', MID - 5, GROUND - 12, 2, 9);
  }),
];

export const lessonOf = (mapId: string): Lesson | undefined => LESSONS.find(l => l.map.id === mapId);

/** The level of a lesson. There is nothing in it but its shape. */
export const lessonLevel = ({ map }: Lesson): Level =>
  ({ mapId: map.id, seed: 0, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] });
