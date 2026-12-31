import { COLS, ROWS, TILE } from '../core/constants';
import type { Level, MapDef, Rect } from '../core/types';
import { MAPS } from './layouts';

/**
 * Six short levels for the very first visit. Each one needs exactly one move
 * more than the one before, and says so without a word: by its shape, and with
 * the keys of that move drawn into it. The last one is a trap: whoever takes the
 * first way down to the flag they see is stuck, and only then learns the key for that.
 *
 * They are not in MAPS, so nobody can choose them and the engine never builds on
 * them, but `mapById` knows them. Their shapes are worked out from COLS and ROWS,
 * so they fit a level of any size. lessons.test.ts proves that each one can be
 * beaten with its move, and not without it.
 */
export type Move = 'run' | 'jump' | 'high' | 'drop' | 'wall' | 'restart';
/** Keys that are shown in the air above a tile. `held`: they are not only tapped. */
export interface Sign { show: readonly ('move' | 'run' | 'jump' | 'drop' | 'restart')[]; col: number; row: number; held?: boolean }
export interface Lesson {
  move: Move; map: MapDef; signs: readonly Sign[];
  /** Whoever stands in here never gets out. Its sign is only there for them. */
  trap?: Rect;
}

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

/** `high`, `up`: how far above the ground it starts and ends, and where a sign is. */
interface Shape { from: number; to: number; high?: number; up?: number; signs: readonly (Omit<Sign, 'row'> & { up?: number })[]; trap?: Rect }
function lesson(move: Move, world: string, o: Shape, shape: Parameters<typeof base>[0]): Lesson {
  // a world that is gone some day is no reason to have no lesson
  const look = MAPS.find(m => m.id === world) ?? MAPS[0]!;
  return {
    move, signs: o.signs.map(({ up = 0, ...sign }) => ({ ...sign, row: GROUND - 1 - up })), ...(o.trap ? { trap: o.trap } : {}),
    map: {
      id: `lesson-${move}`, name: look.name, theme: look.theme, backdrop: look.backdrop, scene: look.scene,
      base: base(shape),
      starts: [{ col: o.from, row: GROUND - 1 - (o.high ?? 0) }], goals: [{ col: o.to, row: GROUND - 1 - (o.up ?? 0) }],
    },
  };
}

/** The trap: a cellar under a thick roof. The hole in its middle is too high for a jump, and too far from its walls. */
const ROOF = GROUND - 9, HOLE = 10, CELLAR = { from: 3, to: 21 };

export const LESSONS: readonly Lesson[] = [
  // down over a gap that is too wide for walking. Nobody has to jump yet
  lesson('run', 'first-light', { from: MID - 14, to: MID + 9, high: 5, signs: [{ show: ['move'], col: MID - 12, up: 5 }, { show: ['run'], col: MID - 6, up: 5, held: true }] }, put => {
    put('#', 0, GROUND - 5, MID - 3, 5);
    put('.', MID - 3, GROUND, 4, PIT);
    put('~', MID - 3, ROWS - 1, 4, 1);
  }),
  // a gap
  lesson('jump', 'metro', { from: MID - 8, to: MID + 8, signs: [{ show: ['jump'], col: MID - 4 }] }, put => {
    put('.', MID - 1, GROUND, 3, PIT);
    put('~', MID - 1, ROWS - 1, 3, 1);
  }),
  // big steps, each as high as a jump gets when the key is held
  lesson('high', 'pyramids', { from: MID - 15, to: MID + 15, up: 9, signs: [{ show: ['jump'], col: MID - 11, held: true }] }, put => {
    put('#', MID - 8, GROUND - 3, COLS, 3);
    put('#', MID, GROUND - 6, COLS, 3);
    put('#', MID + 8, GROUND - 9, COLS, 3);
  }),
  // a room without a door, but with a thin floor
  lesson('drop', 'happy-trees', { from: MID - 5, to: MID + 9, high: 5, signs: [{ show: ['drop'], col: MID - 2, up: 5 }] }, put => {
    put('#', 0, 0, MID - 7, GROUND);
    put('#', MID + 1, 0, 3, GROUND - 3);
    put('=', MID - 7, GROUND - 5, 8, 1);
  }),
  // two walls
  lesson('wall', 'neon-roofs', { from: MID - 6, to: MID + 9, up: 8, signs: [{ show: ['jump'], col: MID - 6 }] }, put => {
    put('#', 0, 0, MID - 8, GROUND);
    put('#', MID, GROUND - 8, COLS, 8);
    put('#', MID - 5, GROUND - 12, 2, 9);
  }),
  // two cellars, and the flag is in the one behind the wall
  lesson('restart', 'night-shift', {
    from: 2, to: CELLAR.to + 5, high: GROUND - ROOF, signs: [{ show: ['restart'], col: HOLE + 6 }],
    trap: { x: CELLAR.from * TILE, y: (ROOF + 2) * TILE, w: (CELLAR.to - CELLAR.from) * TILE, h: (GROUND - ROOF - 2) * TILE },
  }, put => {
    put('#', 0, ROOF, COLS, GROUND - ROOF);
    put('.', CELLAR.from, ROOF + 2, CELLAR.to - CELLAR.from, GROUND - ROOF - 2);
    put('.', CELLAR.to + 2, ROOF + 2, COLS - CELLAR.to - 4, GROUND - ROOF - 2);
    put('.', HOLE, ROOF, 4, 2);
    put('.', CELLAR.to + 9, ROOF, 4, 2);
  }),
];

export const lessonOf = (mapId: string): Lesson | undefined => LESSONS.find(l => l.map.id === mapId);

/** The level of a lesson. There is nothing in it but its shape. */
export const lessonLevel = ({ map }: Lesson): Level =>
  ({ mapId: map.id, seed: 0, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: [] });
