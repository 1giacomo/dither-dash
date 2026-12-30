import './select.css';
import { COLS, HEIGHT, ROWS, WIDTH } from '../core/constants';
import type { MapDef } from '../core/types';
import { bayer, ditherRect } from '../design/dither';
import { COLOR, rgb } from '../design/palette';
import { beside, slide, wayTo } from '../design/ring';
import { drawText } from '../design/text';
import { T, withTheme } from '../design/theme';
import { landmarksOf } from '../pieces';
import { createWorld, stepPieces } from '../sim/world';
import { baseAt, drawBase, MAPS } from '.';

export interface MapSelectOptions {
  /** The map to begin with. null = "Surprise me". */
  current: string | null;
  /** Another one is in the middle now. null = any map. */
  onPick(mapId: string | null): void;
  /** The one in the middle was pressed: off to it. */
  onGo(): void;
}
export interface MapSelect {
  /** The one before (−1) or after (1), from wherever the focus is. */
  step(by: 1 | -1): void;
  /** What the one in the middle is called. */
  readonly name: string;
  /** CSS pixels for a pixel of the pictures. Also after the window has changed. */
  fit(scale: number): void;
  destroy(): void;
}

/** This many level pixels become one of the picture. */
export const SHRINK = 2;
const W = WIDTH / SHRINK, H = HEIGHT / SHRINK, CELL = W / COLS;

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

/** "Surprise me" shows slices of these, with a question mark in front. */
const SLICES = MAPS.slice(1, 5);
function drawSurprise(g: CanvasRenderingContext2D, x: number, y: number): void {
  const wide = W / SLICES.length;
  SLICES.forEach((map, i) => {
    const done = previews.get(map.id);
    if (done) g.drawImage(done, i * wide, 0, wide, H, x + i * wide, y, wide, H);
    g.fillStyle = COLOR.night;
    if (i) g.fillRect(x + i * wide - 1, y, 2, H);
  });
  g.fillStyle = COLOR.night;
  g.fillRect(x + W / 2 - 32, y + H / 2 - 40, 64, 80);
  drawText(g, '?', x + W / 2, y + H / 2 - 25, COLOR.gold, 10, 'center');
}

/** In pixels of the pictures: the frame around one, the gap to the next, and how much of that can be seen. */
const RIM = 1, GAP = 6, PEEK = 40, PITCH = W + 2 * RIM + GAP;
/** How much of the ones at the side is dark. */
const DIM = 0.55;
/** CSS pixels a finger has to go for the next one, and ms between two steps of a wheel. */
const SWIPE = 30, WHEEL = 180;

/**
 * The worlds, one huge picture at a time. The ones before and after peek in at
 * the sides, and it goes round without an end, beginning at "Surprise me".
 * Click one at the side, swipe, or use a wheel to move it, see also `step`.
 * Whoever shows it writes the name. Needs `fit` once.
 */
export function mountMapSelect(root: HTMLElement, options: MapSelectOptions): MapSelect {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const strip = document.createElement('div'), g = canvas(1, H + 2 * RIM);
  strip.className = 'map-select';
  strip.setAttribute('role', 'radiogroup');
  strip.setAttribute('aria-label', 'Map');
  g.canvas.setAttribute('aria-hidden', 'true');
  strip.append(g.canvas);

  const choices = [{ id: null, name: 'Surprise me' }, ...MAPS].map(({ id, name }, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', name);
    button.addEventListener('click', () => { if (i === chosen) options.onGo(); else pick(i, true); });
    strip.append(button);
    return { id, name, button };
  });
  const count = choices.length;
  let chosen = Math.max(0, choices.findIndex(c => c.id === options.current)), at = chosen, scale = 1, stale = true;

  const show = () => choices.forEach(({ button }, i) => {
    button.setAttribute('aria-checked', String(i === chosen));
    button.tabIndex = i === chosen ? 0 : -1;
  });
  const pick = (index: number, focus = false) => {
    const had = focus || choices.some(c => c.button === document.activeElement);
    chosen = index;
    show();
    if (had) { choices[chosen]!.button.hidden = false; choices[chosen]!.button.focus({ preventScroll: true }); }
    options.onPick(choices[chosen]!.id);
  };
  const step = (by: 1 | -1) => pick(beside(count, chosen, by));

  // ── Mouse and fingers ───────────────────────────────────────────────────
  let from: number | null = null, swiped = false, wheeled = 0, turned = -Infinity;
  strip.addEventListener('pointerdown', e => { from = e.clientX; swiped = false; });
  strip.addEventListener('pointermove', e => {
    if (from === null || !e.buttons || Math.abs(e.clientX - from) < SWIPE) return;
    step(e.clientX < from ? 1 : -1);
    from = null; swiped = true;
  });
  // a swipe is not also a click on whatever it ends on
  strip.addEventListener('click', e => { if (swiped) { e.stopPropagation(); swiped = false; } }, true);
  strip.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.timeStamp - turned < WHEEL) return;
    wheeled += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheeled) < 20) return;
    step(wheeled > 0 ? 1 : -1);
    wheeled = 0; turned = e.timeStamp;
  }, { passive: false });

  // ── Drawing ─────────────────────────────────────────────────────────────
  /** The next picture that is needed and not painted yet: first what is in the middle, then what peeks in. */
  const missing = (): MapDef | undefined => [chosen, beside(count, chosen, 1), beside(count, chosen, -1)]
    .flatMap(i => (choices[i]!.id === null ? SLICES : [MAPS[i - 1]!])).find(map => !previews.has(map.id));

  function draw(): void {
    const wide = g.canvas.width;
    g.clearRect(0, 0, wide, g.canvas.height);
    choices.forEach(({ id, button }, i) => {
      const away = wayTo(count, at, i), x = Math.round(wide / 2 - W / 2 + away * PITCH);
      button.hidden = x > wide || x + W < 0;
      if (button.hidden) return;
      button.style.left = `${(x - RIM) * scale}px`;
      g.fillStyle = i === chosen ? COLOR.gold : COLOR.line;
      g.fillRect(x - RIM, 0, W + 2 * RIM, H + 2 * RIM);
      g.fillStyle = COLOR.night;
      g.fillRect(x, RIM, W, H);
      const picture = id === null ? null : previews.get(id);
      if (id === null) drawSurprise(g, x, RIM); else if (picture) g.drawImage(picture, x, RIM);
      ditherRect(g, { x, y: RIM, w: W, h: H }, COLOR.night, Math.min(1, Math.abs(away)) * DIM);
    });
  }

  show();
  root.append(strip);
  let last = performance.now(), request = requestAnimationFrame(function frame(now) {
    request = requestAnimationFrame(frame);
    const passed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (at !== chosen) { at = slide(count, at, chosen, passed, calm.matches); stale = true; }
    if (stale) { stale = false; draw(); return; }
    // one picture at a time, and none while it slides, so that nothing ever stutters
    const map = missing();
    if (map) { preview(map); stale = true; }
  });
  return {
    step,
    get name() { return choices[chosen]!.name; },
    fit(size) {
      scale = size;
      const wide = Math.min(Math.floor((strip.parentElement?.clientWidth || W) / scale), W + 2 * (RIM + GAP + PEEK));
      g.canvas.width = wide;
      strip.style.width = `${wide * scale}px`; strip.style.height = `${(H + 2 * RIM) * scale}px`;
      strip.style.setProperty('--wide', `${(W + 2 * RIM) * scale}px`);
      stale = true;
    },
    destroy() { cancelAnimationFrame(request); strip.remove(); },
  };
}
