import { COLS } from '../core/constants';
import type { MapDef, Tile } from '../core/types';
import { SUNSET } from '../design/theme';
import { shapesOf } from './shapes';
import * as theme from './themes';
import * as arcade from './worlds/arcade';
import * as candy from './worlds/candy';
import * as cave from './worlds/cave';
import * as city from './worlds/city';
import * as clouds from './worlds/clouds';
import * as courtyard from './worlds/courtyard';
import * as desktop from './worlds/desktop';
import * as factory from './worlds/factory';
import * as forest from './worlds/forest';
import * as harbour from './worlds/harbour';
import * as hotel from './worlds/hotel';
import * as lounge from './worlds/lounge';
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
  // left to right over an island in the wide gap, or up to the shelf behind it
  {
    id: 'first-light', shapes: shapesOf('first-light'), name: 'First light', theme: SUNSET, ...placed(sunset),
    base: [
      ...rows(11, EMPTY),
      '................................######..........',
      '..........=====.................######..........',
      EMPTY,
      ...rows(2, '......................##........................'),
      '.....................#####......................',
      ...rows(2, '###..................#####...................###'),
      ...rows(4, '########.............#####..............########'),
      '########~~~~~~~~~~~~~#####~~~~~~~~~~~~~~########',
    ],
    landmarks: [
      { type: 'landmark.daybreak', col: 10, row: 19, cols: 9, short: { cols: 5 } },
      { type: 'landmark.daybreak', col: 28, row: 17, cols: 10, params: { phase: 0.4 }, short: { cols: 5 } },
    ],
    starts: [at(1, 16), at(5, 18)],
    goals: [at(46, 16), at(42, 18), at(36, 10)],
  },
  // left to right: up the big steps, down the shaft in the tip, or in by the door to the burial chamber
  {
    id: 'pyramids', name: 'Pyramids', theme: theme.PYRAMIDS, ...placed(pyramids),
    base: [
      ...rows(5, EMPTY),
      ...rows(3, '.................................##..##.........'),
      ...rows(4, '..............................#####..#####......'),
      ...rows(2, '...........................######......######...'),
      ...rows(3, '###.....................######............######'),
      ...rows(3, '######....................................######'),
      ...rows(3, '#########............###########################'),
      '#########~~~~~~~~~~~~###########################',
    ],
    landmarks: [{ type: 'landmark.scales', col: 14, row: 11, params: { arm: 4, cord: 5 }, short: { col: 23, row: 7, params: { arm: 2, cord: 2 } } }],
    starts: [at(1, 13), at(4, 16), at(7, 19)],
    goals: [at(33, 4), at(38, 4), at(36, 19), at(46, 13)],
  },
  // left to right: over to the big tree, up its trunk by the branches, or on to the last one
  {
    id: 'happy-trees', shapes: shapesOf('happy-trees'), name: 'Happy trees', theme: theme.FOREST, ...placed(forest),
    base: [
      ...rows(6, EMPTY),
      ...rows(2, '....................#########...................'),
      ...rows(3, '.......................###......................'),
      '....................===###===...................',
      ...rows(2, '.......................###.............#########'),
      '.......................###................###...',
      '.......................###===.............###...',
      '.......................###................###...',
      ...rows(2, '.......................###.....#####......###...'),
      ...rows(2, '#######................###......###.......###...'),
      ...rows(2, '..###..................###......###.......###...'),
      '~~###~~~~~~~~~~~~~~~~~~###~~~~~~###~~~~~~~###~~~',
    ],
    landmarks: [{ type: 'landmark.sapling', col: 12, row: 19, params: { grow: 9, root: 4 }, short: { col: 37, row: 19, cols: 2, params: { grow: 5 } } }],
    starts: [at(1, 18), at(5, 18)],
    goals: [at(21, 5), at(27, 5), at(41, 11), at(46, 11)],
  },
  // bottom to top, changing direction on every floor of the station
  {
    id: 'metro', name: 'Last train', theme: theme.METRO, ...placed(metro),
    base: [
      ...rows(2, '#'.repeat(COLS)),
      ...rows(5, EMPTY),
      '##################.....###############..........',
      ...rows(3, EMPTY),
      '.........................................=======',
      ...rows(3, EMPTY),
      '..........################.....#################',
      ...rows(6, EMPTY),
      '###################......#######################',
      '###################~~~~~~#######################',
    ],
    landmarks: [{ type: 'landmark.train', col: 2, row: 19, cols: 12, params: { between: 28, before: 6, after: 2, speed: 8 } }],
    starts: [at(46, 21), at(41, 21), at(36, 21)],
    goals: [at(1, 6), at(6, 6), at(12, 6)],
  },
  // up in one elevator, over the ballroom, and on up in the other one: neither of them goes all the way
  {
    id: 'grand-hotel', name: 'Grand hotel', theme: theme.HOTEL, ...placed(hotel, 0, 0),
    base: [
      ...rows(5, EMPTY),
      '###################################......#######',
      ...rows(5, EMPTY),
      '#######......####..............####......#######',
      ...rows(5, EMPTY),
      '#######......###################################',
      ...rows(5, EMPTY),
      '#######......###################################',
    ],
    landmarks: [
      { type: 'landmark.paternoster', col: 7, row: 21, params: { high: 15, speed: 5, phase: 0.8 }, short: { params: { high: 9 } } },
      { type: 'landmark.paternoster', col: 35, row: 9, params: { high: 11, speed: 5, turn: -1, phase: 0.3 } },
    ],
    starts: [at(2, 22), at(22, 22), at(44, 22)],
    goals: [at(2, 4), at(15, 4), at(28, 4), at(44, 4), at(44, 10)],
  },
  // two houses with six floors each, one floor always a little too high, and the washing goes back and forth in between
  {
    id: 'laundry-day', name: 'Laundry day', theme: theme.COURTYARD, ...placed(courtyard, 0, 0),
    base: [
      ...rows(3, EMPTY),
      '================................================',
      ...rows(3, EMPTY),
      '================................================',
      ...rows(3, EMPTY),
      '================................================',
      ...rows(3, EMPTY),
      '================................================',
      ...rows(3, EMPTY),
      '================................================',
      ...rows(3, EMPTY),
      '################################################',
    ],
    landmarks: [
      { type: 'landmark.laundry', col: 17, row: 15, params: { speed: 3.5 } },
      { type: 'landmark.laundry', col: 17, row: 7, params: { speed: 3.5, turn: -1, phase: 0.5 }, short: { params: { speed: 2.5 } } },
    ],
    starts: [at(2, 22), at(24, 22), at(45, 22), at(13, 18)],
    goals: [at(6, 2), at(13, 2), at(34, 2), at(45, 2)],
  },
  // right to left and up: by the wisp below, or up the side of the towering one
  {
    id: 'cloud-nine', shapes: shapesOf('cloud-nine'), name: 'Cloud nine', theme: theme.CLOUDS, ...placed(clouds),
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '.................####...........................'),
      '.................####..................#######..',
      '###########......####..................#######..',
      '###########......####...........................',
      '.########........####...........................',
      ...rows(3, '.................####...........................'),
      ...rows(3, EMPTY),
      '......=====.........................############',
      '....................................############',
      '.......................=====........########....',
      ...rows(3, EMPTY),
      '~'.repeat(COLS),
    ],
    landmarks: [{ type: 'landmark.balloon', col: 29, row: 17, params: { up: 11, drift: -6 } }],
    starts: [at(46, 16), at(42, 16), at(38, 16)],
    goals: [at(1, 7), at(7, 7), at(18, 4), at(43, 6)],
  },
  // out in a boat while the sea is there. The cave below the cliff is full of it: through there once it is gone, and up past a ship that sank
  {
    id: 'low-tide', name: 'Low tide', theme: theme.HARBOUR, ...placed(harbour),
    base: [
      ...rows(4, '..........................##########............'),
      ...rows(2, '...........................########.............'),
      '...........................########........=====',
      ...rows(2, '...........................########.............'),
      '............................######..............',
      '............................######....==========',
      '............................######..............',
      '########....................######..............',
      '########......###...........######..............',
      '########......###............####...............',
      ...rows(2, '########......###...............................'),
      '########......###.....................=========.',
      ...rows(4, '########......###...............................'),
      ...rows(2, '################################################'),
    ],
    landmarks: [{ type: 'landmark.tide', col: 10, row: 21, params: { other: 11, left: 2, right: 35, round: 11, phase: 0.55 }, short: { params: { other: 0 } } }],
    starts: [at(1, 11), at(6, 11), at(15, 12)],
    goals: [at(43, 16), at(40, 9), at(46, 5)],
  },
  // right to left: off the roof, down into the alley and up the neon sign. Falling only costs time
  {
    id: 'neon-roofs', name: 'Neon roofs', theme: theme.CITY, ...placed(city),
    base: [
      ...rows(4, EMPTY),
      '........................=====...................',
      ...rows(2, '############....................................'),
      ...rows(5, '############..........................##########'),
      '############.......................===##########',
      '############..........................##########',
      '......................................##########',
      ...rows(2, '.........................######.......##########'),
      '.........................######....===##########',
      ...rows(4, '.........................######.......##########'),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.sign', col: 14, row: 8, short: { params: { letters: 1 } } }],
    starts: [at(46, 6), at(41, 6)],
    goals: [at(1, 4), at(7, 4), at(26, 3)],
  },
  // right to left and up over two cakes of different heights, with a fountain before, between and behind them
  {
    id: 'sugar-rush', shapes: shapesOf('sugar-rush'), name: 'Sugar rush', theme: theme.CANDY, ...placed(candy),
    base: [
      ...rows(5, EMPTY),
      '.............=====..............................',
      ...rows(2, '######..........................................'),
      ...rows(5, EMPTY),
      ...rows(2, '...........................#####................'),
      ...rows(2, '.............#####........#######...............'),
      ...rows(2, '............#######.......#######...............'),
      ...rows(4, '#####.......#######.......#######.......########'),
      '#####~~~~~~~#######~~~~~~~#######~~~~~~~########',
    ],
    landmarks: [
      { type: 'landmark.soda', col: 34, row: 20, rows: 3, params: { high: 8, throw: 3 } },
      { type: 'landmark.soda', col: 20, row: 18, rows: 5, params: { high: 9, throw: 3, phase: 0.37 } },
      { type: 'landmark.soda', col: 6, row: 20, rows: 3, params: { high: 10, throw: 3, phase: 0.74 } },
    ],
    starts: [at(46, 18), at(41, 18)],
    goals: [at(1, 5), at(5, 5), at(14, 4)],
  },
  // right to left over somebody who fell asleep on the couch: from the popcorn onto the belly, and up with a breath
  {
    id: 'do-not-wake', name: 'Do not wake', theme: theme.LOUNGE, ...placed(lounge, 0, 0), drawn: 17,
    base: [
      ...rows(6, EMPTY),
      '.....................======.....................',
      ...rows(3, EMPTY),
      '=======.........................................',
      ...rows(6, EMPTY),
      '....##.............................####......###',
      '.######............................####......###',
      '########...........................####.....####',
      '########..####..................##.####.....####',
      ...rows(3, '##############..................################'),
    ],
    landmarks: [{ type: 'landmark.giant', col: 14, row: 20, params: { breath: 2, phase: 0.65 }, short: { params: { rise: 1, sneeze: 3 } } }],
    starts: [at(46, 16), at(36, 16)],
    goals: [at(2, 9), at(24, 5)],
  },
  // bottom to top through a hanging flue, bouncing from side to side. Falling only costs time
  {
    id: 'night-shift', shapes: shapesOf('night-shift'), name: 'Night shift', theme: theme.FACTORY, ...placed(factory),
    base: [
      ...rows(4, EMPTY),
      '...................###...###....................',
      ...rows(3, '....................##...##.....................'),
      ...rows(2, '######..............##...##...............######'),
      ...rows(4, '....................##...##.....................'),
      '====................##...##.................====',
      ...rows(2, '....................##...##.....................'),
      ...rows(5, EMPTY),
      ...rows(2, '#'.repeat(COLS)),
    ],
    landmarks: [
      { type: 'landmark.crane', col: 7, row: 20, cols: 3, params: { lift: 10, across: 6, speed: 5, wait: 0.75, phase: 0.95 } },
      { type: 'landmark.crane', col: 37, row: 20, params: { lift: 10, across: -6, speed: 5, wait: 0.75 } },
    ],
    starts: [at(3, 21), at(23, 21), at(44, 21)],
    goals: [at(1, 7), at(20, 3), at(26, 3), at(46, 7)],
  },
  // top right to bottom left, along a cliff one can slide down
  {
    id: 'first-snow', name: 'First snow', theme: theme.SNOW, ...placed(snow),
    base: [
      ...rows(5, EMPTY),
      ...rows(2, '.....................................###########'),
      ...rows(2, '........................................########'),
      '..........=====.........................########',
      ...rows(3, '........................................########'),
      '====.................................===########',
      '........................................########',
      ...rows(4, '...........................###..........########'),
      ...rows(4, '########...................###..........########'),
      '########~~~~~~~~~~~~~~~~~~~###~~~~~~~~~~########',
    ],
    landmarks: [{ type: 'landmark.gondola', col: 33, row: 3, params: { across: -22, drop: 11, cabins: 7 }, short: { params: { across: -7, drop: 4, cabins: 3 } } }],
    starts: [at(46, 4), at(41, 4), at(38, 12)],
    goals: [at(1, 18), at(6, 18), at(2, 12), at(12, 8)],
  },
  // left to right and up, over the copies that a dragged window leaves behind
  {
    id: 'not-responding', name: 'Not responding', theme: theme.DESKTOP, ...placed(desktop),
    base: [
      ...rows(6, EMPTY),
      '..................==.................#########..',
      ...rows(3, '.....................................#########..'),
      '....................#####............#########..',
      '.............==.....#####.......................',
      ...rows(4, EMPTY),
      '...==...........................................',
      EMPTY,
      '..................................#######.......',
      '...........==.....................#######.......',
      ...rows(2, EMPTY),
      '################................................',
      '################~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    landmarks: [{ type: 'landmark.window', col: 19, row: 20, params: { across: 13, up: 11 }, short: { params: { across: 4, up: 5 } } }],
    starts: [at(1, 21), at(4, 15)],
    goals: [at(41, 5), at(37, 17), at(22, 9)],
  },
  // left to right through a cave
  {
    id: 'glow-caps', shapes: shapesOf('glow-caps'), name: 'Glow caps', theme: theme.CAVE, ...placed(cave),
    base: [
      ...rows(2, '#'.repeat(COLS)),
      '########......##............####........########',
      '####..........##............####...........#####',
      '##............##............####..............##',
      '##............##.............##...............##',
      '#.............##.............##................#',
      '#.............##...............................#',
      ...rows(4, '#..............................................#'),
      ...rows(2, '#.............................###..............#'),
      ...rows(2, '#.....................................##########'),
      '#..........................................#####',
      ...rows(2, '#..................#####...................#####'),
      '#..........................................#####',
      ...rows(3, '########...................................#####'),
      '########~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#####',
    ],
    landmarks: [
      { type: 'landmark.glowcap', col: 11, row: 20, params: { stem: 3 } },
      { type: 'landmark.glowcap', col: 26, row: 18, params: { stem: 5 }, short: { col: 15 } },
      { type: 'landmark.glowcap', col: 34, row: 19, params: { stem: 4 } },
    ],
    starts: [at(1, 19), at(5, 19)],
    goals: [at(45, 13), at(40, 13)],
  },
  // left to right: slide down the wall, pass under it and climb its other side
  {
    id: 'insert-coin', name: 'Insert coin', theme: theme.ARCADE, ...placed(arcade),
    base: [
      '#'.repeat(COLS),
      ...rows(7, '.....................######.....................'),
      ...rows(2, '###########..........######..........###########'),
      '######................####................######',
      ...rows(3, '......................####......................'),
      ...rows(3, EMPTY),
      '=====......................................=====',
      ...rows(2, EMPTY),
      '.....................======.....................',
      ...rows(2, EMPTY),
      '~'.repeat(COLS),
    ],
    landmarks: [{ type: 'landmark.invaders', col: 6, row: 16, cols: 12, params: { steps: 23, beat: 0.3 }, short: { params: { steps: 3 } } }],
    starts: [at(1, 7), at(7, 7), at(1, 16)],
    goals: [at(46, 7), at(40, 7), at(46, 16)],
  },
  // left to right over a black sea, after the light
  {
    id: 'lights-out', name: 'Lights out', theme: theme.NIGHT_SEA, ...placed(sea),
    base: [
      ...rows(7, EMPTY),
      ...rows(2, '..........................................######'),
      ...rows(4, EMPTY),
      ...rows(4, '.......................##.......................'),
      ...rows(5, '######.................##.................######'),
      ...rows(2, '######~~~~~~~~~~~~~~~~~##~~~~~~~~~~~~~~~~~######'),
    ],
    landmarks: [{ type: 'landmark.lamp', col: 23, row: 11, params: { lap: 15, glow: 2.4, phase: 0.05 }, short: { params: { rocks: 6 } } }],
    starts: [at(0, 16), at(4, 16)],
    goals: [at(45, 16), at(45, 6)],
  },
  // left to right over nothing at all, along the ring of a planet
  {
    id: 'last-fragments', name: 'Last fragments', theme: theme.SPACE, ...placed(space, 128, 48),
    base: [
      ...rows(5, EMPTY),
      '.................................##.............',
      EMPTY,
      '.######.........................................',
      '...###..........................................',
      ...rows(2, '.........................................######.'),
      '..........................................####..',
      ...rows(2, EMPTY),
      '.............##.................................',
      ...rows(2, EMPTY),
      ...rows(2, '######..........................................'),
      '.####...................................#####...',
      '.........................................###....',
      EMPTY,
      ...rows(2, '~'.repeat(COLS)),
    ],
    landmarks: [{ type: 'landmark.ring', col: 23, row: 11, params: { wide: 15, rocks: 8, lap: 16 }, short: { params: { rocks: 3, turn: -1 } } }],
    starts: [at(1, 16), at(4, 6)],
    goals: [at(44, 8), at(42, 18)],
  },
];
