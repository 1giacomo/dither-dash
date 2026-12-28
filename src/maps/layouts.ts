import { COLS } from '../core/constants';
import type { MapDef, Tile } from '../core/types';
import { SUNSET } from '../design/theme';
import * as theme from './themes';
import * as arcade from './worlds/arcade';
import * as candy from './worlds/candy';
import * as cave from './worlds/cave';
import * as city from './worlds/city';
import * as clouds from './worlds/clouds';
import * as factory from './worlds/factory';
import * as forest from './worlds/forest';
import * as metro from './worlds/metro';
import * as pyramids from './worlds/pyramids';
import * as snow from './worlds/snow';
import * as space from './worlds/space';
import * as sunset from './worlds/sunset';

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
    id: 'first-light', name: 'First light', theme: SUNSET, backdrop: sunset.backdrop, scene: sunset.scene,
    base: [
      ...rows(13, EMPTY),
      ...rows(4, '######....................######'),
      '######~~~~~~~~~~~~~~~~~~~~######',
    ],
    starts: [at(1, 12), at(4, 12)],
    goals: [at(30, 12), at(27, 12)],
  },
  // left to right: up the big steps, down the shaft in the tip, or in by the door to the burial chamber
  {
    id: 'pyramids', name: 'Pyramids', theme: theme.PYRAMIDS, backdrop: pyramids.backdrop, scene: pyramids.scene,
    base: [
      ...rows(5, EMPTY),
      ...rows(3, '.......................##..##...'),
      ...rows(3, '....................#####..#####'),
      ...rows(1, '.................#####......####'),
      ...rows(2, '............................####'),
      ...rows(3, '#####..........#################'),
      '#####~~~~~~~~~~#################',
    ],
    starts: [at(1, 13), at(4, 13)],
    goals: [at(23, 4), at(28, 4), at(26, 13), at(31, 7)],
  },
  // left to right: over to the big tree, up its trunk by the branches, or on to the last one
  {
    id: 'happy-trees', name: 'Happy trees', theme: theme.FOREST, backdrop: forest.backdrop, scene: forest.scene,
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '..............#######...........'),
      ...rows(1, '................###.............'),
      '.............===###===..........',
      ...rows(2, '................###.......######'),
      ...rows(2, '................###.........###.'),
      ...rows(2, '#####...........###.........###.'),
      ...rows(2, '.###............###.........###.'),
      '~###~~~~~~~~~~~~###~~~~~~~~~###~',
    ],
    starts: [at(1, 12), at(4, 12)],
    goals: [at(15, 4), at(19, 4), at(27, 8), at(30, 8)],
  },
  // bottom to top, changing direction on every floor of the station
  {
    id: 'metro', name: 'Last train', theme: theme.METRO, backdrop: metro.backdrop, scene: metro.scene,
    base: [
      '#'.repeat(COLS),
      ...rows(3, EMPTY),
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
  // right to left and up: by the wisp below, or up the side of the towering one
  {
    id: 'cloud-nine', name: 'Cloud nine', theme: theme.CLOUDS, backdrop: clouds.backdrop, scene: clouds.scene,
    base: [
      ...rows(3, EMPTY),
      ...rows(3, '...........###..................'),
      ...rows(2, '#######....###..................'),
      ...rows(1, '.#####.....###..................'),
      ...rows(3, EMPTY),
      ...rows(2, '......................#########.'),
      '.............====.......######..',
      ...rows(2, EMPTY),
      '~'.repeat(COLS),
    ],
    starts: [at(29, 11), at(26, 11), at(23, 11)],
    goals: [at(1, 5), at(5, 5), at(12, 2)],
  },
  // right to left: up the face of the tower, then down into the alley or across it
  {
    id: 'neon-roofs', name: 'Neon roofs', theme: theme.CITY, backdrop: city.backdrop, scene: city.scene,
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '...........####.................'),
      ...rows(5, '####.......####.................'),
      ...rows(1, '########...####.................'),
      ...rows(4, '########...####...........######'),
      '########~~~####~~~~~~~~~~~######',
    ],
    starts: [at(30, 12), at(27, 12)],
    goals: [at(1, 6), at(6, 11), at(12, 4)],
  },
  // right to left: up the cake, around the icing on its top and down the other side
  {
    id: 'sugar-rush', name: 'Sugar rush', theme: theme.CANDY, backdrop: candy.backdrop, scene: candy.scene,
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
    id: 'night-shift', name: 'Night shift', theme: theme.FACTORY, backdrop: factory.backdrop, scene: factory.scene,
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
    id: 'first-snow', name: 'First snow', theme: theme.SNOW, backdrop: snow.backdrop, scene: snow.scene,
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
    id: 'glow-caps', name: 'Glow caps', theme: theme.CAVE, backdrop: cave.backdrop, scene: cave.scene,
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
  // left to right: slide down the wall, pass under it and climb its other side
  {
    id: 'insert-coin', name: 'Insert coin', theme: theme.ARCADE, backdrop: arcade.backdrop, scene: arcade.scene,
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
    id: 'last-fragments', name: 'Last fragments', theme: theme.SPACE, backdrop: space.backdrop, scene: space.scene,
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
