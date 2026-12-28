import './select.css';
import { COLS, HEIGHT, ROWS, WIDTH } from '../core/constants';
import type { MapDef } from '../core/types';
import { ditherField } from '../design/dither';
import { COLOR, rgb } from '../design/palette';
import { drawText } from '../design/text';
import { baseAt, MAPS } from '.';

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

const previews = new Map<string, HTMLCanvasElement>();

/** Shrinking the dithered picture would turn it to mush, so the small one is dithered anew. */
function preview(map: MapDef): HTMLCanvasElement {
  let done = previews.get(map.id);
  if (done) return done;
  const big = canvas(WIDTH, HEIGHT), g = canvas(W, H);
  map.backdrop(big);
  const { data } = big.getImageData(0, 0, WIDTH, HEIGHT), dark = rgb(COLOR.night)[0], light = rgb(COLOR.plum)[0];
  ditherField(g, W, H, [COLOR.night, COLOR.plum], (x, y) => {
    let sum = 0;
    for (let dy = 0; dy < SHRINK; dy++) for (let dx = 0; dx < SHRINK; dx++) {
      sum += Math.min(light, data[((y * SHRINK + dy) * WIDTH + x * SHRINK + dx) * 4]!);
    }
    return (sum / SHRINK ** 2 - dark) / (light - dark);
  });
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const tile = baseAt(map, col, row), x = col * CELL, y = row * CELL;
    if (tile === '.') continue;
    const open = row > 0 && baseAt(map, col, row - 1) !== tile;
    if (tile === '~') {
      g.fillStyle = COLOR.night;
      g.fillRect(x, y, CELL, CELL);
      g.fillStyle = COLOR.red;
      if (open) g.fillRect(x, y + (col * 7 % 3), 3, 1);
      continue;
    }
    if (tile === '#') {
      g.fillStyle = open ? COLOR.orange : COLOR.crimson;
      g.fillRect(x, y, CELL, CELL);
    }
    g.fillStyle = COLOR.gold;
    if (open) g.fillRect(x, y, CELL, 1);
    if (tile === '=') { g.fillStyle = COLOR.orange; g.fillRect(x, y + 1, CELL, 1); }
  }
  previews.set(map.id, done = g.canvas);
  return done;
}

/** A strip of several maps, with a question mark on top. */
function drawSurprise(g: CanvasRenderingContext2D): void {
  const strips = 8, wide = W / strips;
  for (let i = 0; i < strips; i++) g.drawImage(preview(MAPS[(i * 3 + 1) % MAPS.length]!), i * wide, 0, wide, H, i * wide, 0, wide, H);
  g.fillStyle = COLOR.night;
  g.fillRect(W / 2 - 14, H / 2 - 18, 28, 36);
  drawText(g, '?', W / 2 + 1, H / 2 - 12, COLOR.gold, 5, 'center');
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
    if (to === null && e.key !== 'Enter' && e.key !== ' ') return;
    // the game listens on the window: the same keys would move and jump, and Space would not press the button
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
