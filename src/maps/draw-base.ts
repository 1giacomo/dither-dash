import { COLS, HEIGHT, ROWS, TILE, WIDTH } from '../core/constants';
import type { MapDef } from '../core/types';
import { bayer } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR, rgb } from '../design/palette';
import { baseAt } from './base';

type Rgb = readonly [number, number, number];

const NIGHT = rgb(COLOR.night), PLUM = rgb(COLOR.plum), CRIMSON = rgb(COLOR.crimson);
const RED = rgb(COLOR.red), ORANGE = rgb(COLOR.orange), GOLD = rgb(COLOR.gold), INK = rgb(COLOR.ink);
/** From the darkest inside of a rock to its sunlit skin. */
const EARTH: readonly Rgb[] = [NIGHT, PLUM, CRIMSON, RED, ORANGE];
/** How far darkness creeps up out of the void, in px. */
const DREAD = 26;

/** Straight line between points [depth, brightness]. */
function along(points: readonly (readonly [number, number])[], at: number): number {
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!;
    if (at <= x1) return y0 + ((at - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1]![1];
}
/** Bright under the gold edge, then quickly dark, so big rocks stay calm. */
const SKIN = [[2, 4], [6, 3.5], [16, 2.6], [40, 1.9], [90, 1.35], [150, 1.15]] as const;

const earth = (level: number, x: number, y: number): Rgb =>
  EARTH[Math.max(0, Math.min(4, Math.floor(level + bayer(x & 7, y & 7))))]!;

/** Ground, one-way platforms and void. Painted once per level into its own canvas. */
export function drawBase(g: CanvasRenderingContext2D, map: MapDef): void {
  const layer = document.createElement('canvas');
  layer.width = WIDTH; layer.height = HEIGHT;
  const own = layer.getContext('2d')!, image = own.createImageData(WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    const color = pixel(map, x, y);
    if (color) image.data.set([color[0], color[1], color[2], 255], (y * WIDTH + x) * 4);
  }
  own.putImageData(image, 0, 0);
  g.drawImage(layer, 0, 0);
}

function pixel(map: MapDef, x: number, y: number): Rgb | null {
  const tile = baseAt(map, x >> 4, y >> 4);
  if (tile === '#') return ground(map, x, y);
  if (tile === '~') return abyss(map, x, y);
  return (tile === '=' ? plank(map, x, y) : null) ?? air(map, x, y);
}

/** Beyond the edge of the screen the rock goes on, so it gets no rim there. */
const rock = (map: MapDef, col: number, row: number): boolean =>
  baseAt(map, Math.max(0, Math.min(COLS - 1, col)), Math.max(0, Math.min(ROWS - 1, row))) === '#';

/** How deep a pixel lies under the surface of this column. Rock that hangs from the ceiling has none: keep it dark. */
function depthIn(map: MapDef, col: number, y: number): number {
  let top = y >> 4;
  while (top >= 0 && rock(map, col, top - 1)) top--;
  return top < 0 ? 60 + y : y - top * TILE;
}

function ground(map: MapDef, x: number, y: number): Rgb {
  const col = x >> 4, row = y >> 4, px = x & 15, py = y & 15;
  let depth = depthIn(map, col, y);
  if (depth < 2) return GOLD;
  // light also comes in from lower steps next door, or two heights would meet in a hard seam
  for (const dir of [-1, 1]) for (let i = 1; i < 4 && rock(map, col + dir * i, row); i++) {
    const across = (dir < 0 ? px : 15 - px) + (i - 1) * TILE + 1;
    depth = Math.min(depth, depthIn(map, col + dir * i, y) + 6 + across * 1.6);
  }

  let level = along(SKIN, depth);
  // strata: short dark cracks, and now and then a paler stone
  const cx = Math.floor((x + ((y >> 3) & 1) * 9) / 18), cy = y >> 3, seed = noise(cx + 5, cy + 60);
  const inCell = (x + (cy & 1) * 9) % 18;
  if (depth > 5 && y % 8 === 3 && inCell > 2 && inCell < 4 + seed * 13 && seed > 0.45) level -= 0.75;
  else if (depth > 9 && seed < 0.09 && inCell < 4 && y % 8 > 4) level += 0.55;

  // Sides can be held on to: a bright edge with notches, like the holds on a climbing wall.
  // Orange and not gold, because nobody can stand there. Undersides only get a dark rim.
  const side = Math.min(rock(map, col - 1, row) ? 99 : px, rock(map, col + 1, row) ? 99 : 15 - px);
  const under = rock(map, col, row + 1) ? 99 : 15 - py;
  const corner = [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) =>
    rock(map, col + dx!, row) && rock(map, col, row + dy!) && !rock(map, col + dx!, row + dy!)
    && (dx! < 0 ? px : 15 - px) === 0 && (dy! < 0 ? py : 15 - py) === 0);
  if (side === 0) return ORANGE;
  const notch = noise(y >> 3, col + (px < 8 ? 70 : 90)), from = 1 + Math.floor(notch * 5);
  if (side < 2 + ((notch * 37) % 1) * 3 && y % 8 >= from && y % 8 < from + 2) return y % 8 === from ? ORANGE : RED;
  if (under === 0 || corner) return CRIMSON;
  if (under < 4) level = Math.min(level, 1 + under * 0.25);
  if (side < 5) level -= side < 3 ? 1 : 0.5;
  return earth(Math.max(level, 1), x, y);
}

/** Thin and worn through at the bottom: you can jump up through it. */
function plank(map: MapDef, x: number, y: number): Rgb | null {
  const py = y & 15, col = x >> 4, row = y >> 4;
  if (py > 5) return null;
  if (py < 2) return GOLD;
  const end = (baseAt(map, col - 1, row) !== '=' && (x & 15) < 2) || (baseAt(map, col + 1, row) !== '=' && (x & 15) > 13);
  if (py === 5 && !end && x % 8 > 4) return null;
  return end ? RED : earth(4.1 - (py - 2) * 0.45, x, y);
}

/** The void's edge is torn into strips of a few px. */
const stripAt = (x: number): number => Math.floor(x / 5 + noise(Math.floor(x / 23), 9) * 2);
/** Where a strip begins, counted down from the top of the tile. It never starts below the deadly part. */
const tear = (strip: number): number =>
  noise(strip, 23) > 0.86 ? -3 - Math.floor(noise(strip, 29) * 8) : Math.floor(noise(strip, 13) * 6);
/** The glowing line along the top of a strip. */
const seam = (strip: number): Rgb => {
  const pick = noise(strip, 17);
  return pick < 0.5 ? RED : pick < 0.8 ? CRIMSON : pick < 0.86 ? INK : NIGHT;
};

/** Nothing. Only its edge glitches, as if the picture ended here. */
function abyss(map: MapDef, x: number, y: number): Rgb | null {
  let top = y >> 4;
  while (top > 0 && baseAt(map, x >> 4, top - 1) === '~') top--;
  const depth = y - top * TILE, strip = stripAt(x), edge = tear(strip);
  if (depth < edge) return air(map, x, y);
  if (depth === edge) return seam(strip);
  // the last scan lines of whatever fell in
  const line = Math.floor(x / 11), glow = noise(line, y + 90);
  if (depth > edge + 1 && y % 3 === 0 && glow < 0.16 * (1 - depth / 30)) return glow < 0.05 ? CRIMSON : PLUM;
  return NIGHT;
}

/** Empty tiles: a dark outline around rock, and darkness rising from the void. */
function air(map: MapDef, x: number, y: number): Rgb | null {
  const near = (dx: number, dy: number) =>
    x + dx >= 0 && x + dx < WIDTH && y + dy >= 0 && y + dy < HEIGHT && baseAt(map, (x + dx) >> 4, (y + dy) >> 4) === '#';
  if (near(-1, 0) || near(1, 0) || near(0, -1)) return NIGHT;
  for (let up = 0; up <= DREAD; up++) {
    const row = (y + up) >> 4;
    if (row >= ROWS || baseAt(map, x >> 4, row) === '#') return null;
    if (baseAt(map, x >> 4, row) !== '~') continue;
    const above = row * TILE - y, strip = stripAt(x), edge = tear(strip);
    if (-above === edge) return seam(strip);
    if (-above > edge) return NIGHT;
    // scraps that came loose from the edge
    const scrap = noise(x >> 2, (y >> 1) + 200);
    if (above > 0 && above < 14 && y % 2 === 0 && scrap < 0.05 * (1 - above / 16)) return scrap < 0.02 ? RED : CRIMSON;
    return bayer(x & 7, y & 7) < 0.85 * (1 - above / DREAD) ? NIGHT : null;
  }
  return null;
}
