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
import { placed } from './worlds/paint';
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
    id: 'first-light', name: 'First light', theme: SUNSET, ...placed(sunset),
    base: [
      ...rows(13, EMPTY),
      ...rows(2, '###..................................###'),
      ...rows(4, '########........................########'),
      '########~~~~~~~~~~~~~~~~~~~~~~~~########',
    ],
    landmarks: [{ type: 'landmark.daybreak', col: 10, row: 15, cols: 20, short: { cols: 10 } }],
    starts: [at(1, 12), at(5, 14)],
    goals: [at(38, 12), at(34, 14)],
  },
  // left to right: up the big steps, down the shaft in the tip, or in by the door to the burial chamber
  {
    id: 'pyramids', name: 'Pyramids', theme: theme.PYRAMIDS, ...placed(pyramids),
    base: [
      ...rows(6, EMPTY),
      ...rows(3, '............................##..##......'),
      ...rows(3, '.........................#####..#####...'),
      '.....................######......#######',
      ...rows(3, '.................................#######'),
      ...rows(3, '######............######################'),
      '######~~~~~~~~~~~~######################',
    ],
    landmarks: [{ type: 'landmark.scales', col: 11, row: 8, params: { arm: 4, cord: 5 }, short: { col: 19, row: 5, params: { arm: 2, cord: 3 } } }],
    starts: [at(1, 15), at(4, 15)],
    goals: [at(28, 5), at(33, 5), at(31, 15), at(36, 8)],
  },
  // left to right: over to the big tree, up its trunk by the branches, or on to the last one
  {
    id: 'happy-trees', name: 'Happy trees', theme: theme.FOREST, ...placed(forest),
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '..................#######...............'),
      ...rows(2, '....................###.................'),
      '.................===###===..............',
      ...rows(2, '....................###..........#######'),
      '....................###............###..',
      '....................###===.........###..',
      '....................###............###..',
      ...rows(2, '######..............###............###..'),
      ...rows(2, '.###................###............###..'),
      '~###~~~~~~~~~~~~~~~~###~~~~~~~~~~~~###~~',
    ],
    landmarks: [{ type: 'landmark.sapling', col: 10, row: 15, params: { grow: 7, root: 4 }, short: { col: 28, cols: 2, params: { grow: 5 } } }],
    starts: [at(1, 14), at(4, 14)],
    goals: [at(19, 4), at(23, 4), at(34, 9), at(38, 9)],
  },
  // bottom to top, changing direction on every floor of the station
  {
    id: 'metro', name: 'Last train', theme: theme.METRO, ...placed(metro),
    base: [
      ...rows(2, '#'.repeat(COLS)),
      ...rows(4, EMPTY),
      '###############....#############........',
      ...rows(5, EMPTY),
      '........#############....###############',
      ...rows(5, EMPTY),
      '################.....###################',
      '################~~~~~###################',
    ],
    landmarks: [{ type: 'landmark.train', col: 2, row: 15, cols: 10, params: { between: 22, before: 6, after: 2, speed: 8 } }],
    starts: [at(38, 17), at(34, 17), at(30, 17)],
    goals: [at(1, 5), at(5, 5), at(10, 5)],
  },
  // up through four floors, in an elevator that never stops
  {
    id: 'grand-hotel', name: 'Grand hotel', theme: theme.HOTEL, ...placed(hotel, 0, 0),
    base: [
      ...rows(3, EMPTY),
      '=================......=================',
      EMPTY,
      '.===....................................',
      EMPTY,
      '=================......=================',
      ...rows(3, EMPTY),
      '=================......=================',
      EMPTY,
      '....................................===.',
      EMPTY,
      '=================......=================',
      ...rows(3, EMPTY),
      '#################......#################',
    ],
    landmarks: [{ type: 'landmark.paternoster', col: 17, row: 18, params: { high: 19, speed: 5, phase: 0.8 }, short: { params: { high: 7 } } }],
    starts: [at(11, 18), at(15, 18)],
    goals: [at(10, 2), at(28, 2), at(33, 6)],
  },
  // right to left and up: by the wisp below, or up the side of the towering one
  {
    id: 'cloud-nine', name: 'Cloud nine', theme: theme.CLOUDS, ...placed(clouds),
    base: [
      ...rows(4, EMPTY),
      ...rows(3, '..............###.......................'),
      ...rows(2, '#########.....###.......................'),
      '.#######......###.......................',
      '..............###.......................',
      ...rows(3, EMPTY),
      '.....====...................###########.',
      '............................###########.',
      '...................====......########...',
      ...rows(2, EMPTY),
      '~'.repeat(COLS),
    ],
    landmarks: [{ type: 'landmark.balloon', col: 24, row: 14, params: { up: 9, drift: -5 } }],
    starts: [at(37, 13), at(33, 13), at(29, 13)],
    goals: [at(1, 6), at(6, 6), at(15, 3)],
  },
  // left to right: over the sea floor at low tide, or in the boats at high tide
  {
    id: 'low-tide', name: 'Low tide', theme: theme.HARBOUR, ...placed(harbour),
    base: [
      ...rows(5, EMPTY),
      '....................................====',
      ...rows(2, EMPTY),
      '.................====..........=========',
      EMPTY,
      ...rows(8, '#######.................................'),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.tide', col: 11, row: 17, params: { other: 14, left: 4, right: 26, phase: 0.45 }, short: { params: { other: 0 } } }],
    starts: [at(1, 9), at(5, 9)],
    goals: [at(33, 7), at(38, 4)],
  },
  // right to left: off the roof, down into the alley and up the neon sign. Falling only costs time
  {
    id: 'neon-roofs', name: 'Neon roofs', theme: theme.CITY, ...placed(city),
    base: [
      ...rows(4, EMPTY),
      ...rows(2, '##########..............................'),
      ...rows(4, '##########......................########'),
      '##########...................===########',
      ...rows(3, '................................########'),
      '......................#####..===########',
      ...rows(3, '......................#####.....########'),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.sign', col: 12, row: 6, short: { params: { letters: 1 } } }],
    starts: [at(38, 5), at(34, 5)],
    goals: [at(1, 3), at(6, 3)],
  },
  // right to left and up: a big cake in the middle, one that hangs high behind it, and a fountain in front of each that throws you there
  {
    id: 'sugar-rush', name: 'Sugar rush', theme: theme.CANDY, ...placed(candy),
    base: [
      ...rows(4, EMPTY),
      '..................=====.................',
      ...rows(2, '######..................................'),
      ...rows(4, EMPTY),
      ...rows(2, '..................#####.................'),
      ...rows(2, '................#########...............'),
      ...rows(4, '#####...........#########........#######'),
      '#####~~~~~~~~~~~#########~~~~~~~~#######',
    ],
    landmarks: [
      { type: 'landmark.soda', col: 27, row: 16, rows: 3, params: { high: 7, throw: 3 } },
      { type: 'landmark.soda', col: 9, row: 14, rows: 5, params: { high: 4, throw: 3, phase: 0.5 } },
    ],
    starts: [at(38, 14), at(34, 14)],
    goals: [at(1, 4), at(5, 4), at(19, 3)],
  },
  // right to left over somebody who is asleep, from his toes to his head, and up with his breath. He is all the ground there is
  {
    id: 'do-not-wake', name: 'Do not wake', theme: theme.HILLS, ...placed(hills), drawn: 13,
    base: [
      ...rows(3, EMPTY),
      '..................====..................',
      ...rows(2, EMPTY),
      '======..................................',
      ...rows(6, EMPTY),
      '....##...............................###',
      '.######..............................###',
      '########.....................##.....####',
      '########..##..............######....####',
      ...rows(3, '############..............##############'),
    ],
    landmarks: [{ type: 'landmark.giant', col: 12, row: 16, params: { breath: 2, phase: 0.65 }, short: { params: { rise: 1, sneeze: 3 } } }],
    starts: [at(38, 12), at(30, 14)],
    goals: [at(2, 5), at(20, 2)],
  },
  // bottom to top through a hanging flue, bouncing from side to side. Falling only costs time
  {
    id: 'night-shift', name: 'Night shift', theme: theme.FACTORY, ...placed(factory),
    base: [
      ...rows(4, EMPTY),
      '...............###...###................',
      ...rows(2, '................##...##.................'),
      ...rows(2, '######..........##...##...........######'),
      ...rows(3, '................##...##.................'),
      '====............##...##.............====',
      ...rows(5, EMPTY),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [
      { type: 'landmark.crane', col: 7, row: 16, cols: 3, params: { lift: 8, across: 4, speed: 5, wait: 0.75, phase: 0.95 } },
      { type: 'landmark.crane', col: 28, row: 16, params: { lift: 8, across: -4, speed: 5, wait: 0.75 } },
    ],
    starts: [at(3, 17), at(19, 17), at(36, 17)],
    goals: [at(1, 6), at(16, 3), at(22, 3), at(38, 6)],
  },
  // top right to bottom left, along a cliff one can slide down
  {
    id: 'first-snow', name: 'First snow', theme: theme.SNOW, ...placed(snow),
    base: [
      ...rows(4, EMPTY),
      ...rows(2, '...............................#########'),
      ...rows(5, '.................................#######'),
      '====..........................===#######',
      ...rows(2, '.................................#######'),
      ...rows(2, '...................###...........#######'),
      ...rows(3, '#######............###...........#######'),
      '#######~~~~~~~~~~~~###~~~~~~~~~~~#######',
    ],
    landmarks: [{ type: 'landmark.gondola', col: 27, row: 3, params: { across: -17, drop: 8, cabins: 6 }, short: { params: { across: -6, drop: 3, cabins: 3 } } }],
    starts: [at(38, 3), at(34, 3), at(31, 10)],
    goals: [at(1, 15), at(5, 15), at(1, 10)],
  },
  // left to right and up, over the copies that a dragged window leaves behind
  {
    id: 'not-responding', name: 'Not responding', theme: theme.DESKTOP, ...placed(desktop),
    base: [
      ...rows(5, EMPTY),
      '...................==..........#######..',
      ...rows(2, '...............................#######..'),
      '...........==..................#######..',
      ...rows(3, EMPTY),
      '...==...................................',
      ...rows(2, EMPTY),
      '.........==.................######......',
      '............................######......',
      EMPTY,
      '##############..........................',
      '##############~~~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    landmarks: [{ type: 'landmark.window', col: 16, row: 17, params: { across: 10, up: 9 }, short: { params: { across: -3, up: 9 } } }],
    starts: [at(1, 17), at(4, 11)],
    goals: [at(34, 4), at(30, 14)],
  },
  // left to right through a cave
  {
    id: 'glow-caps', name: 'Glow caps', theme: theme.CAVE, ...placed(cave),
    base: [
      ...rows(2, '#'.repeat(COLS)),
      '#######.....##..........####......######',
      '####........##..........####........####',
      '##..........##..........####..........##',
      '#...........##...........##............#',
      '#...........##.........................#',
      ...rows(5, '#......................................#'),
      ...rows(2, '#...............................########'),
      '#...................................####',
      '#................#####..............####',
      '#######..........#####..............####',
      ...rows(2, '#######.............................####'),
      '#######~~~~~~~~~~~~~~~~~~~~~~~~~~~~~####',
    ],
    landmarks: [{ type: 'landmark.glowcap', col: 10, row: 16, params: { stem: 3 } }, { type: 'landmark.glowcap', col: 25, row: 15, params: { stem: 4 }, short: { col: 13 } }],
    starts: [at(1, 15), at(4, 15)],
    goals: [at(37, 11), at(33, 11)],
  },
  // left to right: slide down the wall, pass under it and climb its other side
  {
    id: 'insert-coin', name: 'Insert coin', theme: theme.ARCADE, ...placed(arcade),
    base: [
      '#'.repeat(COLS),
      ...rows(6, '..................####..................'),
      ...rows(2, '#########.........####.........#########'),
      '#####.............####.............#####',
      ...rows(4, EMPTY),
      '====................................====',
      EMPTY,
      '..................====..................',
      ...rows(2, EMPTY),
      '~'.repeat(COLS),
    ],
    landmarks: [{ type: 'landmark.invaders', col: 5, row: 13, cols: 10, params: { steps: 19, beat: 0.3 }, short: { params: { steps: 3 } } }],
    starts: [at(1, 6), at(6, 6), at(1, 13)],
    goals: [at(38, 6), at(33, 6), at(38, 13)],
  },
  // left to right over a black sea, after the light
  {
    id: 'lights-out', name: 'Lights out', theme: theme.NIGHT_SEA, ...placed(sea),
    base: [
      ...rows(6, EMPTY),
      ...rows(2, '...................................#####'),
      ...rows(3, EMPTY),
      ...rows(3, '...................##...................'),
      ...rows(4, '#####..............##..............#####'),
      ...rows(2, '#####~~~~~~~~~~~~~~##~~~~~~~~~~~~~~#####'),
    ],
    landmarks: [{ type: 'landmark.lamp', col: 19, row: 9, params: { lap: 13, glow: 2.4, phase: 0.25 }, short: { params: { rocks: 5 } } }],
    starts: [at(0, 13), at(3, 13)],
    goals: [at(37, 13), at(37, 5)],
  },
  // left to right over nothing at all, along the ring of a planet
  {
    id: 'last-fragments', name: 'Last fragments', theme: theme.SPACE, ...placed(space, 64, 16),
    base: [
      ...rows(6, EMPTY),
      '.#####..................................',
      '..###...................................',
      EMPTY,
      ...rows(2, '..................................#####.'),
      '...................................###..',
      ...rows(2, EMPTY),
      ...rows(2, '#####...................................'),
      '.###.............................#####..',
      '..................................###...',
      ...rows(2, '~'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.ring', col: 19, row: 9, params: { wide: 12, rocks: 7, lap: 14 }, short: { params: { rocks: 3, turn: -1 } } }],
    starts: [at(1, 13), at(3, 5)],
    goals: [at(36, 8), at(35, 15)],
  },
];
