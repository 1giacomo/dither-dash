import { COLS } from '../core/constants';
import type { MapDef, Tile } from '../core/types';
import { SUNSET } from '../design/theme';
import * as paint from './backdrops';

const at = (col: number, row: number): Tile => ({ col, row });
/** The same row several times. */
const rows = (count: number, row: string): string[] => Array<string>(count).fill(row);
const EMPTY = '.'.repeat(COLS);

/**
 * Every map leaves its route unfinished on purpose: somewhere the gap is at
 * least 8 tiles wide or the step too high, and the generator has to bridge it.
 *
 * Walls can be climbed. So one that leads to a goal is out of reach too: it
 * starts 5 tiles above whatever is below it, or stands behind such a gap. Pits
 * end in void, but whoever reaches their side in time can climb out.
 *
 * maps.test.ts plays each map without pieces, with a perfect climber.
 * Gentle ones first.
 */
export const MAPS: readonly MapDef[] = [
  // left to right over one wide gap
  {
    id: 'first-light', name: 'First light', theme: SUNSET, backdrop: paint.sunrise,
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
    id: 'twin-islands', name: 'Twin islands', theme: SUNSET, backdrop: paint.twinSuns,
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
  // right to left: up the face of the tower, then down into the alley or across it
  {
    id: 'rooftops', name: 'Rooftops', theme: SUNSET, backdrop: paint.skyline,
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '............####................'),
      ...rows(5, '####........####................'),
      ...rows(1, '########....####................'),
      ...rows(4, '########....####..........######'),
      '########~~~~####~~~~~~~~~~######',
    ],
    starts: [at(30, 12), at(27, 12)],
    goals: [at(1, 6), at(6, 11), at(13, 4)],
  },
  // right to left: up the pillar, around the rim of its head and down the other side
  {
    id: 'old-pillar', name: 'Old pillar', theme: SUNSET, backdrop: paint.eclipse,
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '.............######.............'),
      ...rows(8, '..............####..............'),
      ...rows(2, '#####.........####.........#####'),
      '#####~~~~~~~~~####~~~~~~~~~#####',
    ],
    starts: [at(30, 14), at(27, 14)],
    goals: [at(1, 14), at(4, 14), at(15, 4)],
  },
  // bottom to top through a hanging flue, bouncing from side to side. Falling only costs time
  {
    id: 'chimney', name: 'Chimney', theme: SUNSET, backdrop: paint.lightShaft,
    base: [
      ...rows(4, EMPTY),
      ...rows(1, '...........###...###............'),
      ...rows(1, '............##...##.............'),
      ...rows(2, '#####.......##...##........#####'),
      ...rows(3, '............##...##.............'),
      ...rows(5, EMPTY),
      ...rows(2, '#'.repeat(COLS)),
    ],
    starts: [at(3, 15), at(15, 15), at(28, 15)],
    goals: [at(1, 5), at(12, 3), at(18, 3), at(30, 5)],
  },
  // top right to bottom left, along a cliff one can slide down
  {
    id: 'long-way-down', name: 'Long way down', theme: SUNSET, backdrop: paint.dunes,
    base: [
      ...rows(4, EMPTY),
      ...rows(2, '........................########'),
      ...rows(3, '..........................######'),
      ...rows(1, '===.......................######'),
      ...rows(1, '.......................===######'),
      ...rows(3, '..........................######'),
      ...rows(3, '#######...................######'),
      '#######~~~~~~~~~~~~~~~~~~~######',
    ],
    starts: [at(30, 3), at(27, 3), at(24, 9)],
    goals: [at(1, 13), at(5, 13), at(1, 8)],
  },
  // left to right through a cave
  {
    id: 'hollow', name: 'Hollow', theme: SUNSET, backdrop: paint.echoes,
    base: [
      ...rows(2, '#'.repeat(COLS)),
      '######....##........###....#####',
      '###.......##........###......###',
      '#.........##........###........#',
      '#.........##...................#',
      ...rows(5, '#..............................#'),
      ...rows(2, '#.........................######'),
      ...rows(1, '#.............####...........###'),
      ...rows(1, '######........####...........###'),
      ...rows(2, '######.......................###'),
      '######~~~~~~~~~~~~~~~~~~~~~~~###',
    ],
    starts: [at(1, 13), at(4, 13)],
    goals: [at(29, 10), at(26, 10)],
  },
  // bottom to top, changing direction on every floor
  {
    id: 'switchback', name: 'Switchback', theme: SUNSET, backdrop: paint.storm,
    base: [
      ...rows(4, EMPTY),
      '############...##########.......',
      ...rows(5, EMPTY),
      '.......##########...############',
      ...rows(5, EMPTY),
      '#############.....##############',
      '#############~~~~~##############',
    ],
    starts: [at(30, 15), at(27, 15), at(23, 15)],
    goals: [at(1, 3), at(4, 3), at(8, 3)],
  },
  // left to right: slide down the wall, pass under it and climb its other side
  {
    id: 'dropout', name: 'Dropout', theme: SUNSET, backdrop: paint.brokenGrid,
    base: [
      '#'.repeat(COLS), // or one could climb over the wall, above the screen
      ...rows(5, '..............####..............'),
      ...rows(2, '#######.......####.......#######'),
      ...rows(1, '####..........####..........####'),
      ...rows(3, EMPTY),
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
    id: 'last-fragments', name: 'Last fragments', theme: SUNSET, backdrop: paint.whirl,
    base: [
      ...rows(4, EMPTY),
      '..................===...........',
      '.####...........................',
      '..##............................',
      EMPTY,
      '...........................####.',
      '...........................####.',
      '............###.............##..',
      '............##..................',
      '####............................',
      '####............................',
      '.##.......................####..',
      '...........................##...',
      ...rows(2, '~'.repeat(COLS)),
    ],
    starts: [at(1, 11), at(3, 4)],
    goals: [at(29, 7), at(28, 13)],
  },
];
