import { COLS, HEIGHT, ROWS, TILE, WIDTH } from '../core/constants';
import type { MapDef, Rect } from '../core/types';
import { bayer, ditherRect } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR, rgb } from '../design/palette';
import { T } from '../design/theme';
import { baseAt as tileAt } from './base';
import { holds, inPuff, texture, type Shade } from './materials';

/** How far darkness creeps up out of the void, in px. */
const DREAD = 26;
/** How far sideways a lower step next door still brings light, and a pillar still counts as round, in tiles. */
const NEAR = 4;
/** How much of the picture around the level is dark. */
const SHADE = 0.25;
/** Patterns are counted from here outside of the level, where x and y can be negative. All of them fit into it a whole number of times. */
const FAR = 30240;

/** Where a machine is the ground, it lies in a hollow: so many tiles of real ground go on beside it, and all of it below. */
const BED = 2;

/** Beyond the edge of the screen everything goes on. */
function baseAt(map: MapDef, col: number, row: number): string {
  const c = Math.max(0, Math.min(COLS - 1, col)), r = Math.max(0, Math.min(ROWS - 1, row));
  if (map.drawn === undefined || row < map.drawn) return tileAt(map, c, r);
  return row >= ROWS - BED ? '#' : c === col ? tileAt(map, c, r) : '.';
}
/** The machine draws this part of the ground itself. */
const isDrawn = (map: MapDef, col: number, row: number): boolean => row >= (map.drawn ?? ROWS) && row < ROWS && col >= 0 && col < COLS;

/**
 * Ground, one-way platforms and void. Painted once per level into its own canvas.
 *
 * What it means is the same in every world: the edge color on top = you can
 * stand here, notches on the sides = you can hold on here, a dark rim below =
 * neither, black with torn red sparks = death. ./materials.ts adds the texture.
 */
export function drawBase(g: CanvasRenderingContext2D, map: MapDef): void {
  paintBase(g, map, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, () => false);
}

/**
 * The same for what lies around the level: whatever is at its edge goes on.
 * A little darker, behind a thin line, because nobody can go there. `area` is
 * what the canvas shows, in px of the level. The level itself stays empty.
 */
export function drawAround(g: CanvasRenderingContext2D, map: MapDef, area: Rect): void {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
  paintBase(g, map, area, inside);
  const { x, y, w, h } = area, right = x + w - WIDTH, below = y + h - HEIGHT;
  const strips = [{ x: 0, y: 0, w, h: -y }, { x: 0, y: HEIGHT - y, w, h: below }, { x: 0, y: -y, w: -x, h: HEIGHT }, { x: WIDTH - x, y: -y, w: right, h: HEIGHT }];
  for (const s of strips) if (s.w > 0 && s.h > 0) ditherRect(g, s, T.outline, SHADE);
  g.fillStyle = T.outline;
  g.fillRect(-x - 1, -y - 1, WIDTH + 2, 1); g.fillRect(-x - 1, HEIGHT - y, WIDTH + 2, 1);
  g.fillRect(-x - 1, -y, 1, HEIGHT); g.fillRect(WIDTH - x, -y, 1, HEIGHT);
}

function paintBase(g: CanvasRenderingContext2D, map: MapDef, { x: left, y: top, w, h }: Rect, skip: (x: number, y: number) => boolean): void {
  const layer = document.createElement('canvas');
  layer.width = w; layer.height = h;
  const own = layer.getContext('2d')!, image = own.createImageData(w, h);
  const ramp = [T.outline, T.deep, T.dark, T.mid, T.light], known = new Map<string, readonly number[]>();
  for (let y = top; y < top + h; y++) for (let x = left; x < left + w; x++) {
    if (skip(x, y)) continue;
    const shade = pixel(map, x, y);
    if (shade === null) continue;
    const color = typeof shade === 'string' ? shade : ramp[Math.max(0, Math.min(4, Math.floor(shade + bayer(x & 7, y & 7))))]!;
    let c = known.get(color);
    if (!c) known.set(color, c = rgb(color));
    const i = ((y - top) * w + x - left) * 4;
    image.data[i] = c[0]!; image.data[i + 1] = c[1]!; image.data[i + 2] = c[2]!; image.data[i + 3] = 255;
  }
  own.putImageData(image, 0, 0);
  g.drawImage(layer, 0, 0);
}

function pixel(map: MapDef, x: number, y: number): Shade | null {
  const tile = baseAt(map, x >> 4, y >> 4);
  if (tile === '#') return isDrawn(map, x >> 4, y >> 4) ? null : ground(map, x, y);
  if (tile === '~') return abyss(map, x, y);
  return (tile === '=' ? plank(map, x, y) : null) ?? air(map, x, y);
}

const rock = (map: MapDef, col: number, row: number): boolean => baseAt(map, col, row) === '#';

/** How deep a pixel lies under the surface of this column. What hangs from the ceiling has none: keep it dark. */
function depthIn(map: MapDef, col: number, y: number): number {
  let top = y >> 4;
  while (top >= 0 && rock(map, col, top - 1)) top--;
  return top < 0 ? 60 + Math.max(0, y) : y - top * TILE;
}

function ground(map: MapDef, x: number, y: number): Shade | null {
  const spot = { x: x < 0 ? x + FAR : x, y: y < 0 ? y + FAR : y };
  const col = x >> 4, row = y >> 4, px = x & 15, py = y & 15;
  let depth = depthIn(map, col, y);
  if (depth < 2) return T.edge;
  // light also comes in from lower steps next door, or two heights would meet in a hard seam
  const open = [px, 15 - px], far = [0, 0];
  [-1, 1].forEach((dir, d) => {
    let i = 1;
    for (; i < NEAR && rock(map, col + dir * i, row); i++) {
      const across = open[d]! + (i - 1) * TILE + 1;
      depth = Math.min(depth, depthIn(map, col + dir * i, y) + 6 + across * 1.6);
    }
    far[d] = i < NEAR ? open[d]! + (i - 1) * TILE : 99;
  });

  // Sides can be held on to: a bright edge with notches, like the holds on a climbing wall.
  // Never in the edge color, because nobody can stand there. Undersides only get a dark rim.
  const side = Math.min(rock(map, col - 1, row) ? 99 : px, rock(map, col + 1, row) ? 99 : 15 - px);
  const under = rock(map, col, row + 1) ? 99 : 15 - py;
  if (T.material === 'cloud') {
    const inside = Math.min(side > 15 ? 99 : inPuff(y, side), under > 15 ? 99 : inPuff(x, under));
    if (inside <= 0) return inside < 0 ? null : T.line;
    return texture({ ...spot, depth, side, under, across: null });
  }
  const [lit, shadow] = holds(depth);
  if (side === 0) return lit;
  const at = y & 7, notch = noise(y >> 3, col + (px < 8 ? 70 : 90)), from = 1 + Math.floor(notch * 5);
  if (side < 2 + ((notch * 37) % 1) * 3 && at >= from && at < from + 2) return at === from ? lit : shadow;
  const corner = [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) =>
    rock(map, col + dx!, row) && rock(map, col, row + dy!) && !rock(map, col + dx!, row + dy!)
    && (dx! < 0 ? px : 15 - px) === 0 && (dy! < 0 ? py : 15 - py) === 0);
  if (under === 0 || corner) return T.dark;

  let shade = texture({ ...spot, depth, side, under, across: far[0]! + far[1]! < 64 ? far[0]! / (far[0]! + far[1]!) : null });
  if (typeof shade === 'string') return shade;
  if (under < 4) shade = Math.min(shade, 1 + under * 0.25);
  if (side < 5) shade -= side < 3 ? 1 : 0.5;
  return Math.max(shade, 1);
}

/** Thin and worn through at the bottom: you can jump up through it. */
function plank(map: MapDef, x: number, y: number): Shade | null {
  const py = y & 15, col = x >> 4, row = y >> 4;
  if (py > 5) return null;
  if (py < 2) return T.edge;
  const end = (baseAt(map, col - 1, row) === '.' && (x & 15) < 2) || (baseAt(map, col + 1, row) === '.' && (x & 15) > 13);
  if (py === 5) return end || (x & 7) < 5 ? T.outline : null;
  return end ? T.mid : 4.1 - (py - 2) * 0.6;
}

/** The void's edge is torn into strips of a few px. */
const stripAt = (x: number): number => Math.floor(x / 5 + noise(Math.floor(x / 23), 9) * 2);
/** Where a strip begins, counted down from the top of the tile. It never starts below the deadly part. */
const tear = (strip: number): number =>
  noise(strip, 23) > 0.86 ? -3 - Math.floor(noise(strip, 29) * 8) : Math.floor(noise(strip, 13) * 6);
/** The glowing line along the top of a strip. */
const seam = (strip: number): Shade => {
  const pick = noise(strip, 17);
  return pick < 0.5 ? T.voidSpark : pick < 0.8 ? COLOR.crimson : pick < 0.86 ? COLOR.ink : T.void;
};

/** Nothing. Only its edge glitches, as if the picture ended here. */
function abyss(map: MapDef, x: number, y: number): Shade | null {
  let top = y >> 4;
  while (top > 0 && baseAt(map, x >> 4, top - 1) === '~') top--;
  const depth = y - top * TILE, strip = stripAt(x), edge = tear(strip);
  if (depth < edge) return air(map, x, y);
  if (depth === edge) return seam(strip);
  // the last scan lines of whatever fell in
  const line = Math.floor(x / 11), glow = noise(line, y + 90);
  if (depth > edge + 1 && y % 3 === 0 && glow < 0.16 * (y < HEIGHT ? 1 - depth / 30 : 0.6)) return glow < 0.05 ? COLOR.crimson : COLOR.plum;
  return T.void;
}

/** Empty tiles: a dark outline around the ground, and darkness rising from the void. */
function air(map: MapDef, x: number, y: number): Shade | null {
  const near = (dx: number, dy: number) =>
    baseAt(map, (x + dx) >> 4, (y + dy) >> 4) === '#';
  if (T.material !== 'cloud' && (near(-1, 0) || near(1, 0) || near(0, -1))) return T.outline;
  for (let up = 0; up <= DREAD; up++) {
    const row = (y + up) >> 4;
    if (row >= ROWS || baseAt(map, x >> 4, row) === '#') return null;
    if (baseAt(map, x >> 4, row) !== '~') continue;
    const above = row * TILE - y, strip = stripAt(x), edge = tear(strip);
    if (-above === edge) return seam(strip);
    if (-above > edge) return T.void;
    // scraps that came loose from the edge
    const scrap = noise(x >> 2, (y >> 1) + 200);
    if (above > 0 && above < 14 && y % 2 === 0 && scrap < 0.05 * (1 - above / 16)) return scrap < 0.02 ? T.voidSpark : COLOR.crimson;
    return bayer(x & 7, y & 7) < 0.85 * (1 - above / DREAD) ? T.void : null;
  }
  return null;
}
