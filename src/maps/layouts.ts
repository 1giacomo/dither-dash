import { COLS } from '../core/constants';
import type { MapDef, Tile } from '../core/types';
import { SUNSET } from '../design/theme';
import * as theme from './themes';
import * as arcade from './worlds/arcade';
import * as candy from './worlds/candy';
import * as cave from './worlds/cave';
import * as city from './worlds/city';
import * as clouds from './worlds/clouds';
import * as desktop from './worlds/desktop';
import * as factory from './worlds/factory';
import * as forest from './worlds/forest';
import * as harbour from './worlds/harbour';
import * as hills from './worlds/hills';
import * as hotel from './worlds/hotel';
import * as metro from './worlds/metro';
import * as pyramids from './worlds/pyramids';
import * as sea from './worlds/sea';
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
    landmarks: [{ type: 'landmark.daybreak', col: 8, row: 13, cols: 16, short: { cols: 8 } }],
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
    landmarks: [{ type: 'landmark.scales', col: 9, row: 6, params: { arm: 3.25, cord: 5 }, short: { col: 15, row: 4, params: { arm: 2, cord: 3 } } }],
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
    landmarks: [{ type: 'landmark.sapling', col: 8, row: 13, params: { grow: 6, root: 5 }, short: { col: 23, cols: 2, params: { grow: 5 } } }],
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
    landmarks: [{ type: 'landmark.train', col: 2, row: 13, params: { between: 16, before: 6, after: 2 } }],
    starts: [at(30, 15), at(27, 15), at(23, 15)],
    goals: [at(1, 3), at(4, 3), at(8, 3)],
  },
  // up through four floors, in an elevator that never stops
  {
    id: 'grand-hotel', name: 'Grand hotel', theme: theme.HOTEL, backdrop: hotel.backdrop, scene: hotel.scene,
    base: [
      ...rows(5, EMPTY),
      ...rows(1, '=============......============='),
      ...rows(3, EMPTY),
      ...rows(1, '=============......============='),
      ...rows(3, EMPTY),
      ...rows(1, '=============......============='),
      ...rows(3, EMPTY),
      '#############......#############',
    ],
    landmarks: [{ type: 'landmark.paternoster', col: 13, row: 16, params: { high: 17, speed: 4 }, short: { params: { high: 7 } } }],
    starts: [at(8, 16), at(11, 16)],
    goals: [at(7, 4), at(23, 4), at(27, 8)],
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
      '............======..............',
      ...rows(2, EMPTY),
      '~'.repeat(COLS),
    ],
    landmarks: [{ type: 'landmark.balloon', col: 18, row: 12, params: { up: 7, drift: -2 } }],
    starts: [at(29, 11), at(26, 11), at(23, 11)],
    goals: [at(1, 5), at(5, 5), at(12, 2)],
  },
  // left to right: over the sea floor at low tide, or in the boats at high tide
  {
    id: 'low-tide', name: 'Low tide', theme: theme.HARBOUR, backdrop: harbour.backdrop, scene: harbour.scene,
    base: [
      ...rows(6, EMPTY),
      ...rows(1, '...............===........======'),
      ...rows(1, EMPTY),
      ...rows(8, '#####...........................'),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.tide', col: 9, row: 15, params: { other: 12, left: 4, right: 20, phase: 0.45 }, short: { params: { other: 0 } } }],
    starts: [at(1, 7), at(4, 7)],
    goals: [at(27, 5), at(30, 5)],
  },
  // right to left: off the roof, down into the alley and up the neon sign. Falling only costs time
  {
    id: 'neon-roofs', name: 'Neon roofs', theme: theme.CITY, backdrop: city.backdrop, scene: city.scene,
    base: [
      ...rows(4, EMPTY),
      ...rows(2, '########........................'),
      ...rows(3, '########.................#######'),
      ...rows(1, '########..............===#######'),
      ...rows(3, '.........................#######'),
      ...rows(1, '......................===#######'),
      ...rows(2, '.........................#######'),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.sign', col: 10, row: 4, short: { params: { letters: 1 } } }],
    starts: [at(30, 5), at(27, 5)],
    goals: [at(1, 3), at(5, 3)],
  },
  // right to left: up with the soda, then over a long cake, faster than it is eaten. The ledge high up is only for those who fly far
  {
    id: 'sugar-rush', name: 'Sugar rush', theme: theme.CANDY, backdrop: candy.backdrop, scene: candy.scene,
    base: [
      ...rows(4, EMPTY),
      ...rows(1, '............======..............'),
      ...rows(3, EMPTY),
      ...rows(1, '...........................#####'),
      ...rows(8, '#####......................#####'),
      '#####~~~~~~~~~~~~~~~~~~~~~~#####',
    ],
    landmarks: [
      { type: 'landmark.cake', col: 5, row: 12, cols: 16, rows: 5, params: { bite: 0.4, rest: 1.25 }, short: { col: 15, cols: 6 } },
      { type: 'landmark.soda', col: 23, row: 14, rows: 3, params: { high: 8, throw: 5, phase: 0.3 } },
    ],
    starts: [at(30, 7), at(27, 7)],
    goals: [at(1, 8), at(4, 8), at(13, 3)],
  },
  // right to left over somebody who is asleep, with his breath
  {
    id: 'do-not-wake', name: 'Do not wake', theme: theme.HILLS, backdrop: hills.backdrop, scene: hills.scene,
    base: [
      ...rows(4, EMPTY),
      ...rows(1, '######....===...................'),
      ...rows(2, '######..........................'),
      ...rows(4, EMPTY),
      ...rows(1, '........................########'),
      ...rows(5, '####....................########'),
      '####~..................~########',
    ],
    landmarks: [{ type: 'landmark.giant', col: 10, row: 16, params: { breath: 2, phase: 0.65 }, short: { params: { rise: 1, sneeze: 3 } } }],
    starts: [at(30, 10), at(27, 10)],
    goals: [at(2, 3), at(1, 11), at(11, 3)],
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
    landmarks: [
      { type: 'landmark.crane', col: 5, row: 14, cols: 3, params: { lift: 6, across: 2, speed: 4.5, wait: 0.75, phase: 0.95 } },
      { type: 'landmark.crane', col: 23, row: 14, params: { lift: 6, across: -3, speed: 4.5, wait: 0.75 } },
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
    landmarks: [{ type: 'landmark.gondola', col: 20, row: 3, params: { across: -11, drop: 6 }, short: { params: { across: -4, drop: 2 } } }],
    starts: [at(30, 3), at(27, 3), at(24, 9)],
    goals: [at(1, 13), at(5, 13), at(1, 8)],
  },
  // left to right and up, over the copies that a dragged window leaves behind
  {
    id: 'not-responding', name: 'Not responding', theme: theme.DESKTOP, backdrop: desktop.backdrop, scene: desktop.scene,
    base: [
      ...rows(5, EMPTY),
      ...rows(1, '.........................######.'),
      ...rows(1, '.........==..............######.'),
      ...rows(2, '.........................######.'),
      ...rows(1, EMPTY),
      ...rows(1, '..==............................'),
      ...rows(2, EMPTY),
      ...rows(1, '.......==.......................'),
      ...rows(2, '.......................#####....'),
      ...rows(1, '############....................'),
      '############~~~~~~~~~~~~~~~~~~~~',
    ],
    landmarks: [{ type: 'landmark.window', col: 13, row: 15, params: { across: 8, up: 8 }, short: { params: { across: -3, up: 8 } } }],
    starts: [at(1, 15), at(3, 9)],
    goals: [at(28, 4), at(25, 13)],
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
    landmarks: [{ type: 'landmark.glowcap', col: 8, row: 14, params: { stem: 3 } }, { type: 'landmark.glowcap', col: 20, row: 13, params: { stem: 4 }, short: { col: 11 } }],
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
    landmarks: [{ type: 'landmark.invaders', col: 4, row: 11, cols: 8, params: { steps: 15, beat: 0.3 }, short: { params: { steps: 3 } } }],
    starts: [at(1, 5), at(5, 5), at(1, 11)],
    goals: [at(30, 5), at(26, 5), at(30, 11)],
  },
  // left to right over a black sea, after the light
  {
    id: 'lights-out', name: 'Lights out', theme: theme.NIGHT_SEA, backdrop: sea.backdrop, scene: sea.scene,
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '............................####'),
      ...rows(3, EMPTY),
      ...rows(3, '...............##...............'),
      ...rows(3, '####...........##...........####'),
      ...rows(2, '####~~~~~~~~~~~##~~~~~~~~~~~####'),
    ],
    landmarks: [{ type: 'landmark.lamp', col: 15, row: 8, params: { lap: 12, glow: 2 }, short: { params: { rocks: 5 } } }],
    starts: [at(0, 12), at(3, 12)],
    goals: [at(30, 12), at(30, 4)],
  },
  // left to right over nothing at all, along the ring of a planet
  {
    id: 'last-fragments', name: 'Last fragments', theme: theme.SPACE, backdrop: space.backdrop, scene: space.scene,
    base: [
      ...rows(5, EMPTY),
      '.####...........................',
      '..##............................',
      EMPTY,
      ...rows(2, '...........................####.'),
      '............................##..',
      EMPTY,
      ...rows(2, '####............................'),
      '.##.......................####..',
      '...........................##...',
      ...rows(2, '~'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.ring', col: 15, row: 8, short: { params: { rocks: 3, turn: -1 } } }],
    starts: [at(1, 11), at(3, 4)],
    goals: [at(29, 7), at(28, 13)],
  },
];
