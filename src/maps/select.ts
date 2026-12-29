import './select.css';
import { COLS, HEIGHT, ROWS, WIDTH } from '../core/constants';
import type { MapDef } from '../core/types';
import { bayer } from '../design/dither';
import { COLOR, rgb } from '../design/palette';
import { drawText } from '../design/text';
import { T, withTheme } from '../design/theme';
import { landmarksOf } from '../pieces';
import { createWorld, stepPieces } from '../sim/world';
import { baseAt, drawBase, MAPS } from '.';

export interface MapSelectOptions {
  /** The map to show as chosen. null = "Surprise me". */
  current: string | null;
  /** null = any map. */
  onPick(mapId: string | null): void;
}

/** Previews are a quarter of the level: 4 px per tile. */
const SHRINK = 4, W = WIDTH / SHRINK, H = HEIGHT / SHRINK, CELL = W / COLS;

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

/** Ticks the landmarks have been running when their picture is taken. */
const SHOWN_AT = 150;
const previews = new Map<string, HTMLCanvasElement>();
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

/** Shrinking the dithered picture would turn it to mush, so the small one is dithered anew, in the map's own colors. */
function preview(map: MapDef): HTMLCanvasElement {
  let done = previews.get(map.id);
  if (!done) previews.set(map.id, done = withTheme(map.theme, () => shrink(map)));
  return done;
}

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

/** Slices of four very different maps, with a question mark in front. */
function drawSurprise(g: CanvasRenderingContext2D): void {
  const slices = 4, wide = W / slices;
  g.fillStyle = COLOR.night;
  for (let i = 0; i < slices; i++) {
    g.drawImage(preview(MAPS[i + 1]!), i * wide, 0, wide, H, i * wide, 0, wide, H);
    if (i) g.fillRect(i * wide - 1, 0, 2, H);
  }
  g.fillRect(W / 2 - 16, H / 2 - 20, 32, 40);
  drawText(g, '?', W / 2, H / 2 - 12, COLOR.gold, 5, 'center');
}

/**
 * The map menu: a grid of buttons with little pictures. Tab, arrow keys, Home
 * and End move, Enter and Space pick.
 */
export function mountMapSelect(root: HTMLElement, options: MapSelectOptions): { destroy(): void } {
  const grid = document.createElement('div');
  grid.className = 'map-select';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Map');

  const choices: { id: string | null; button: HTMLButtonElement; draw(): void }[] = [];
  const add = (id: string | null, name: string, draw: (g: CanvasRenderingContext2D) => void) => {
    const button = document.createElement('button'), picture = canvas(W, H), label = document.createElement('span');
    button.type = 'button';
    button.className = 'button';
    label.textContent = name;
    picture.canvas.setAttribute('aria-hidden', 'true');
    button.append(picture.canvas, label);
    button.addEventListener('click', () => { mark(id); options.onPick(id); });
    grid.append(button);
    choices.push({ id, button, draw: () => draw(picture) });
  };
  const mark = (id: string | null) => {
    for (const c of choices) c.button.setAttribute('aria-pressed', String(c.id === id));
  };
  for (const map of MAPS) add(map.id, map.name, g => g.drawImage(preview(map), 0, 0));
  add(null, 'Surprise me', drawSurprise);
  mark(options.current);

  grid.addEventListener('keydown', e => {
    const at = choices.findIndex(c => c.button === document.activeElement);
    if (at < 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const perRow = getComputedStyle(grid).gridTemplateColumns.split(' ').length, last = choices.length - 1;
    const to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1
      : e.key === 'ArrowUp' ? at - perRow : e.key === 'ArrowDown' ? at + perRow
      : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (to === null && !['Enter', ' ', 'Tab'].includes(e.key)) return;
    // the game listens on the window: the same keys would move, jump and open debug mode,
    // and it would keep Space and Tab from doing their job here
    e.stopPropagation();
    if (to === null) return;
    e.preventDefault();
    choices[to]?.button.focus();
  });

  root.append(grid);

  // one picture per frame, so the menu opens at once
  let next = 0, frame = requestAnimationFrame(function paint() {
    choices[next++]!.draw();
    if (next < choices.length) frame = requestAnimationFrame(paint);
  });
  return {
    destroy() {
      cancelAnimationFrame(frame);
      grid.remove();
    },
  };
}
