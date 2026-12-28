import { COLS } from '../core/constants';
import type { MapDef, Tile } from '../core/types';
import * as paint from './backdrops';

const at = (col: number, row: number): Tile => ({ col, row });
/** The same row several times. */
const rows = (count: number, row: string): string[] => Array<string>(count).fill(row);
const EMPTY = '.'.repeat(COLS);

/**
 * Every map leaves its route unfinished on purpose: somewhere the gap is at
 * least 7 tiles wide or the step at least 4 high, and the generator has to bridge it.
 * maps.test.ts plays each one without pieces to make sure.
 * Gentle ones first.
 */
export const MAPS: readonly MapDef[] = [
  // left to right over one wide gap
  {
    id: 'first-light', name: 'First light', backdrop: paint.sunrise,
    base: [
      ...rows(13, EMPTY),
      ...rows(4, '######....................######'),
      '######~~~~~~~~~~~~~~~~~~~~######',
    ],
    starts: [at(1, 12), at(4, 12)],
    goals: [at(30, 12), at(27, 12)],
  },
  // right to left, and the second island is higher
  {
    id: 'twin-islands', name: 'Twin islands', backdrop: paint.twinSuns,
    base: [
      ...rows(8, EMPTY),
      '..########......................',
      '..########......................',
      '...######.......................',
      '....###.........................',
      '......................########..',
      '......................########..',
      '.......................######...',
      '.........................###....',
      EMPTY,
      '~'.repeat(COLS),
    ],
    starts: [at(28, 11), at(25, 11), at(22, 11)],
    goals: [at(2, 7), at(5, 7), at(8, 7)],
  },
  // right to left from roof to roof
  {
    id: 'rooftops', name: 'Rooftops', backdrop: paint.skyline,
    base: [
      ...rows(6, EMPTY),
      ...rows(3, '#####...........................'),
      ...rows(3, '#####............####...........'),
      ...rows(1, '#####...####.....####...........'),
      ...rows(4, '#####...####.....####.....######'),
      '#####~~~####~~~~~####~~~~~######',
    ],
    starts: [at(30, 12), at(27, 12)],
    goals: [at(1, 5), at(4, 5), at(9, 11)],
  },
  // right to left, up one side of the pillar and down the other
  {
    id: 'old-pillar', name: 'Old pillar', backdrop: paint.eclipse,
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '.............######.............'),
      ...rows(8, '..............####..............'),
      ...rows(1, '##########....####....##########'),
      ...rows(1, '##########...######...##########'),
      '##########~~~######~~~##########',
    ],
    starts: [at(30, 14), at(27, 14), at(24, 14)],
    goals: [at(1, 14), at(4, 14), at(7, 14), at(15, 4)],
  },
  // bottom to top, and falling only costs time
  {
    id: 'chimney', name: 'Chimney', backdrop: paint.lightShaft,
    base: [
      ...rows(5, EMPTY),
      ...rows(4, '#####.......................####'),
      ...rows(1, '####........................####'),
      ...rows(1, '####..........====..........####'),
      ...rows(2, '####......................######'),
      ...rows(3, '######....................######'),
      ...rows(2, '#'.repeat(COLS)),
    ],
    starts: [at(8, 15), at(15, 15), at(23, 15)],
    goals: [at(1, 4), at(4, 4), at(30, 4)],
  },
  // top right to bottom left
  {
    id: 'long-way-down', name: 'Long way down', backdrop: paint.dunes,
    base: [
      ...rows(4, EMPTY),
      ...rows(2, '........................########'),
      ...rows(1, '.........................#######'),
      ...rows(2, '..........................######'),
      ...rows(1, '===.......................######'),
      ...rows(1, '.......................===######'),
      ...rows(3, '...........................#####'),
      ...rows(3, '#######....................#####'),
      '#######~~~~~~~~~~~~~~~~~~~~#####',
    ],
    starts: [at(30, 3), at(27, 3), at(24, 9)],
    goals: [at(1, 13), at(5, 13), at(1, 8)],
  },
  // left to right through a cave
  {
    id: 'hollow', name: 'Hollow', backdrop: paint.echoes,
    base: [
      ...rows(2, '#'.repeat(COLS)),
      '#############......#############',
      '#######..###........#####..#####',
      '#.........##.........####......#',
      '#..........#..........##.......#',
      ...rows(5, '#..............................#'),
      ...rows(2, '#........................#######'),
      ...rows(1, '#..............###.......#######'),
      ...rows(3, '########.......###.......#######'),
      '########~~~~~~~###~~~~~~~#######',
    ],
    starts: [at(1, 13), at(4, 13), at(7, 13)],
    goals: [at(30, 10), at(27, 10)],
  },
  // bottom to top, changing direction on every floor
  {
    id: 'switchback', name: 'Switchback', backdrop: paint.storm,
    base: [
      ...rows(6, EMPTY),
      '############...##########.......',
      ...rows(4, EMPTY),
      '.......##########...############',
      ...rows(4, EMPTY),
      '#############.....##############',
      '#############~~~~~##############',
    ],
    starts: [at(30, 15), at(27, 15), at(23, 15)],
    goals: [at(1, 5), at(4, 5), at(8, 5)],
  },
  // left to right: down, under the wall and up again
  {
    id: 'dropout', name: 'Dropout', backdrop: paint.brokenGrid,
    base: [
      ...rows(6, '..............####..............'),
      ...rows(2, '#######.......####.......#######'),
      ...rows(1, '####..........####..........####'),
      ...rows(1, '..............####..............'),
      ...rows(2, EMPTY),
      ...rows(1, '===..........................==='),
      EMPTY,
      ...rows(1, '..............====..............'),
      ...rows(2, EMPTY),
      '~'.repeat(COLS),
    ],
    starts: [at(1, 5), at(5, 5), at(1, 11)],
    goals: [at(30, 5), at(26, 5), at(30, 11)],
  },
  // left to right over nothing at all
  {
    id: 'last-fragments', name: 'Last fragments', backdrop: paint.whirl,
    base: [
      ...rows(4, EMPTY),
      '..................===...........',
      '.####...........................',
      '..##............................',
      EMPTY,
      '...........................####.',
      '...........................####.',
      '.............###............##..',
      '.............##.................',
      '####............................',
      '####............................',
      '.##......................####...',
      '..........................##....',
      ...rows(2, '~'.repeat(COLS)),
    ],
    starts: [at(1, 11), at(3, 4)],
    goals: [at(29, 7), at(27, 13)],
  },
];
