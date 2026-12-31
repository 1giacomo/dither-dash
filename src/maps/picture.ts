import { COLS, HEIGHT, ROWS, WIDTH } from '../core/constants';
import type { MapDef } from '../core/types';
import { bayer } from '../design/dither';
import { rgb } from '../design/palette';
import { T, withTheme } from '../design/theme';
import { landmarksOf } from '../pieces';
import { createWorld, stepPieces } from '../sim/world';
import { baseAt, drawBase } from '.';

/** This many level pixels become one of the picture. */
export const SHRINK = 2;
export const W = WIDTH / SHRINK, H = HEIGHT / SHRINK;
const CELL = W / COLS;

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

/** Ticks the landmarks have been running when their picture is taken. */
const SHOWN_AT = 150;
type Rgb = readonly number[];

/** Finds the two colors that make up a mixed one best, and how much of the second it takes. */
function mixer(colors: readonly string[]): (r: number, g: number, b: number) => readonly [Rgb, Rgb, number] {
  return mixerOf([...new Set(colors)].map(rgb));
}
function mixerOf(all: readonly Rgb[]): (r: number, g: number, b: number) => readonly [Rgb, Rgb, number] {
  const known = new Map<number, readonly [Rgb, Rgb, number]>();
  return (r, g, b) => {
    const key = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2;
    let best = known.get(key);
    if (best) return best;
    let least = Infinity;
    for (const from of all) for (const to of all) {
      const d = [to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!], long = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
      const t = long ? Math.max(0, Math.min(1, ((r - from[0]!) * d[0]! + (g - from[1]!) * d[1]! + (b - from[2]!) * d[2]!) / long)) : 0;
      // two colors that are close to each other make a calmer pattern
      const off = (r - from[0]! - d[0]! * t) ** 2 + (g - from[1]! - d[1]! * t) ** 2 + (b - from[2]! - d[2]! * t) ** 2 + long * t * (1 - t) * 0.12;
      if (off < least) { least = off; best = [from, to, t]; }
    }
    known.set(key, best!);
    return best!;
  };
}

/**
 * A small picture of a world. Shrinking the dithered one would turn it to mush,
 * so it is dithered anew, in the map's own colors. Takes about a tenth of a
 * second, so let picture-worker.ts do it.
 */
export const paintMap = (map: MapDef): HTMLCanvasElement => withTheme(map.theme, () => shrink(map));

function shrink(map: MapDef): HTMLCanvasElement {
  const big = canvas(WIDTH, HEIGHT), g = canvas(W, H);
  map.backdrop(big);
  map.scene?.(big, { time: 2, calm: true });
  drawBase(big, map);
  // what only this map has belongs in its picture
  const front = canvas(WIDTH, HEIGHT), world = createWorld({
    mapId: map.id, seed: 0, difficulty: 0, start: map.starts[0]!, goal: map.goals[0]!, pieces: landmarksOf(map),
  });
  for (let i = 0; i < SHOWN_AT; i++) stepPieces(world);
  for (const rt of world.pieces) rt.def.draw(front, rt, { time: 2, calm: true });
  const things = front.getImageData(0, 0, WIDTH, HEIGHT).data, seen = new Map<number, Rgb>();
  for (let i = 0; i < things.length; i += 4) {
    if (things[i + 3]) seen.set(things[i]! << 16 | things[i + 1]! << 8 | things[i + 2]!, [things[i]!, things[i + 1]!, things[i + 2]!]);
  }
  const thing = mixerOf([...seen.values()]);
  const { data } = big.getImageData(0, 0, WIDTH, HEIGHT), small = g.createImageData(W, H);
  const air = mixer([...T.sky, T.void]), body = mixer([T.light, T.mid, T.dark, T.deep, T.line, T.outline]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sum = [0, 0, 0];
    for (let dy = 0; dy < SHRINK; dy++) for (let dx = 0; dx < SHRINK; dx++) {
      const i = ((y * SHRINK + dy) * WIDTH + x * SHRINK + dx) * 4;
      for (let c = 0; c < 3; c++) sum[c]! += data[i + c]! / SHRINK ** 2;
    }
    const part = [0, 0, 0];
    let much = 0;
    for (let dy = 0; dy < SHRINK; dy++) for (let dx = 0; dx < SHRINK; dx++) {
      const i = ((y * SHRINK + dy) * WIDTH + x * SHRINK + dx) * 4;
      if (things[i + 3]) { much++; for (let c = 0; c < 3; c++) part[c]! += things[i + c]!; }
    }
    if (much > SHRINK ** 2 * 0.4) {
      const [from, to, t] = thing(part[0]! / much, part[1]! / much, part[2]! / much), color = t > bayer(x & 7, y & 7) ? to : from;
      small.data.set([color[0]!, color[1]!, color[2]!, 255], (y * W + x) * 4);
      continue;
    }
    const tile = baseAt(map, Math.floor(x / CELL), Math.floor(y / CELL));
    const [from, to, t] = (tile === '#' ? body : air)(sum[0]!, sum[1]!, sum[2]!);
    const color = t > bayer(x & 7, y & 7) ? to : from;
    small.data.set([color[0]!, color[1]!, color[2]!, 255], (y * W + x) * 4);
  }
  g.putImageData(small, 0, 0);

  // what matters for playing gets a clean line of its own
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const tile = baseAt(map, col, row), x = col * CELL, y = row * CELL;
    const open = row > 0 && baseAt(map, col, row - 1) !== tile;
    if (tile === '.' || !open && tile !== '~') continue;
    if (tile === '~') {
      g.fillStyle = T.void;
      g.fillRect(x, y, CELL, CELL);
      g.fillStyle = T.voidSpark;
      if (open) g.fillRect(x, y + (col * 7 % 3), 3, 1);
      continue;
    }
    g.fillStyle = T.edge;
    g.fillRect(x, y, CELL, 1);
    if (tile === '=') { g.fillStyle = T.mid; g.fillRect(x, y + 1, CELL, 1); }
  }
  return g.canvas;
}
