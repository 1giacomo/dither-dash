import type { View } from '../../core/types';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { ICONS } from '../../pieces/powers/icons';
import { POWERS } from '../../pieces/powers/kinds';
import { px } from './look';
import { canvasOf, reachOf, shapeOf, type G, type Thing } from './things';

// What a building site is made of. Drawn in the colors of a factory at night,
// and what no world has: wood, bricks and blue paper.

const WOOD = { top: '#d9a066', face: '#a86f42', gap: '#6d4630' } as const;
const BRICK = { light: '#6b4038', face: '#57332f', gap: '#3b2224' } as const;
/** Blue paper, in the light and out of it. */
const PAPER = {
  lit: { sheet: '#1d4a80', grid: '#2a5f9c', pencil: '#cfe3f5', rim: '#0f2a4d', pin: COLOR.ink },
  dim: { sheet: '#14304f', grid: '#1a3c61', pencil: '#7291ad', rim: '#0b1c30', pin: COLOR.dim },
} as const;
export const EARTH = WOOD.gap;

/** Height of the planks one walks on, and width of a steel tube. */
export const PLANK = 5, TUBE = 3;

// ── Stripes ───────────────────────────────────────────────────────────────

/** Pixels of gold, and as many of dark. In px/s, how fast they run around the chosen one. The same as around a piece that is not placed yet in the edit mode. */
const STRIPE = 4, RUN = 14, LONG = 512;
const boards = new Map<number, HTMLCanvasElement>();
/** Slanted stripes: something is still to come here. */
export function striped(g: G, x: number, y: number, w: number, h: number, run = 0): void {
  let board = boards.get(h);
  if (!board) {
    const s = canvasOf(LONG, h);
    for (let row = 0; row < h; row++) for (let col = 0; col < LONG; col++) px(s, (col + row) % (STRIPE * 2) < STRIPE ? COLOR.gold : COLOR.night, col, row, 1, 1);
    boards.set(h, board = s.canvas);
  }
  const off = ((Math.floor(-run) % (STRIPE * 2)) + STRIPE * 2) % (STRIPE * 2);
  g.drawImage(board, off, 0, w, h, x, y, w, h);
}
/** They run around a box, clockwise. */
export function runningFrame(g: G, x: number, y: number, w: number, h: number, view: View): void {
  const run = view.calm ? 0 : Math.floor(view.time * RUN);
  striped(g, x, y, w, 1, run); striped(g, x, y + h - 1, w, 1, -run);
  const gold = (at: number): boolean => ((at % (STRIPE * 2)) + STRIPE * 2) % (STRIPE * 2) < STRIPE;
  for (let i = 1; i < h - 1; i++) {
    px(g, gold(i - run) ? COLOR.gold : COLOR.night, x + w - 1, y + i, 1, 1);
    px(g, gold(i + run) ? COLOR.gold : COLOR.night, x, y + i, 1, 1);
  }
}

// ── Walls and plans ───────────────────────────────────────────────────────

const walls = new Map<string, HTMLCanvasElement>();
/** Bricks. Where the wall is not finished, its end is jagged. Painted once. */
export function brickWall(w: number, h: number, openLeft: boolean, openRight: boolean): HTMLCanvasElement {
  const key = `${w} ${h} ${openLeft} ${openRight}`, high = 5, long = 10;
  let done = walls.get(key);
  if (!done) {
    const g = canvasOf(w, h);
    for (let row = 0; row * high < h; row++) {
      const y = h - (row + 1) * high, odd = row % 2, from = openLeft ? (odd ? 2 : 7) : 0, to = w - (openRight ? (odd ? 7 : 2) : 0);
      px(g, BRICK.gap, from, y, to - from, high);
      for (let x = (-odd * long) / 2, i = 0; x < to; x += long, i++) {
        const a = Math.max(from, x), b = Math.min(to, x + long - 1);
        if (b - a < 2) continue;
        px(g, BRICK.face, a, y + 1, b - a, high - 1);
        if (noise(i + 3, row + 7) > 0.62) ditherRect(g, { x: a, y: y + 1, w: b - a, h: high - 1 }, BRICK.light, 0.5);
      }
    }
    walls.set(key, done = g.canvas);
  }
  return done;
}

/** Power-ups all come in the same box. On paper, what is in it tells them apart. */
const iconOf = (type: string): readonly string[] | undefined => ICONS[POWERS.find(kind => `power.${kind.key}` === type)?.id ?? 0];

const plans = new Map<string, HTMLCanvasElement>();
/** A missing piece on blue paper: only its outline, drawn in white, a little above the middle because its level is written below. Painted once. */
export function blueprint(t: Thing, w: number, h: number, light: keyof typeof PAPER): HTMLCanvasElement {
  const key = `${t.id} ${w} ${h} ${light}`;
  let done = plans.get(key);
  if (!done) {
    const g = canvasOf(w, h), { sheet, grid, pencil, rim, pin } = PAPER[light];
    px(g, rim, 0, 0, w, h);
    px(g, sheet, 1, 1, w - 2, h - 2);
    for (let x = 4; x < w - 1; x += 5) px(g, grid, x, 1, 1, h - 2);
    for (let y = 4; y < h - 1; y += 5) px(g, grid, 1, y, w - 2, 1);
    const icon = iconOf(t.id);
    if (icon) icon.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') px(g, c === 'w' ? pencil : rim, (w >> 1) - row.length + i * 2, (h >> 1) - icon.length - 3 + j * 2, 2, 2); }));
    else {
      const r = reachOf(t), x = Math.round((w - t.w + r.left - r.right) / 2), y = Math.max(r.up + 3, Math.round((h + r.up + r.gap) / 2) - 3) - t.feet, line = shapeOf(t, pencil);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) g.drawImage(line, x + dx, y + dy);
      g.drawImage(shapeOf(t, sheet), x, y);
    }
    // a corner that comes loose, and what holds the sheet
    for (let i = 0; i < 5; i++) { g.clearRect(w - 5 + i, h - 1 - i, 5 - i, 1); px(g, pencil, w - 5 + i, h - 6 + i, 1, 1); }
    for (const at of [2, w - 4]) px(g, pin, at, 1, 2, 2);
    plans.set(key, done = g.canvas);
  }
  return done;
}

// ── The scaffold ──────────────────────────────────────────────────────────

/** A steel tube from here down. */
export function tube(g: G, x: number, y: number, h: number): void {
  px(g, T.outline, x - 1, y, TUBE + 2, h);
  px(g, T.mid, x, y, TUBE, h);
  px(g, T.light, x, y, 1, h);
}
/** What holds two of them together. */
export function joint(g: G, x: number, y: number): void {
  px(g, T.outline, x - 2, y - 1, TUBE + 4, 6);
  px(g, T.light, x - 1, y, TUBE + 2, 4);
  px(g, T.dark, x - 1, y + 3, TUBE + 2, 1);
}
/** Two thin tubes that cross, far back. */
export function brace(g: G, x: number, y: number, w: number, h: number): void {
  rope(g, T.dark, x, y, x + w - 1, y + h - 1); rope(g, T.dark, x, y + h - 1, x + w - 1, y);
}
/** Wood, and a striped board where something is still to come. */
export function planks(g: G, x: number, y: number, w: number, open: readonly { x: number; w: number }[]): void {
  px(g, T.outline, x, y - 1, w, PLANK + 2);
  px(g, WOOD.top, x, y, w, 1);
  px(g, WOOD.face, x, y + 1, w, PLANK - 1);
  px(g, WOOD.gap, x, y + PLANK - 1, w, 1);
  for (let at = 13; at < w - 3; at += 23) px(g, WOOD.gap, x + at, y + 1, 1, PLANK - 1);
  for (const o of open) { px(g, T.outline, o.x, y, o.w, PLANK); striped(g, o.x, y + 1, o.w, PLANK - 2); }
}
export function ladder(g: G, x: number, y: number, h: number): void {
  for (const at of [x, x + 5]) { px(g, T.outline, at - 1, y, 3, h); px(g, WOOD.top, at, y, 1, h); }
  for (let row = 3; row < h; row += 5) px(g, WOOD.face, x + 1, y + row, 4, 1);
}
/** From one point to another, one pixel wide. */
function rope(g: G, color: string, x0: number, y0: number, x1: number, y1: number): void {
  const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) px(g, color, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 1, 1);
}

// ── The crane ─────────────────────────────────────────────────────────────

/** How far it lifts the chosen piece off the planks, and how long the ropes are above it. */
const LIFT = 4, ROPES = 5;
/** How high the top of its hook is above what hangs on it. */
export const HOOK = ROPES + 2;
/** The boom is so high above the scaffold. */
const BOOM = 25;

/** Four long bars with a zigzag between them. */
function lattice(g: G, x: number, y: number, w: number, h: number): void {
  const flat = w > h, long = flat ? w : h, thick = flat ? h : w;
  px(g, T.outline, x - 1, y - 1, w + 2, h + 2);
  const bar = (along: number, across: number, size: number, color: string): void => (flat ? px(g, color, x + along, y + across, size, 1) : px(g, color, x + across, y + along, 1, size));
  for (let i = 0; i < long; i++) bar(i, 1 + Math.abs((i % (2 * (thick - 2))) - (thick - 2)), 1, COLOR.pufferShade);
  bar(0, 0, long, COLOR.gold); bar(0, thick - 1, long, COLOR.puffer);
}

/** Drives to the chosen piece, takes hold of it and lifts it a little. All in pixels of the site. */
export class Crane {
  private x = NaN;
  private y = 0;
  private id = '';
  private up = 0;
  private k = 0;

  /** To where the hook should be. `k`: how big the site is drawn. When that changes, it is simply there. */
  follow(id: string, x: number, y: number, k: number, passed: number, calm: boolean): void {
    if (Number.isNaN(this.x) || calm || this.k !== k) Object.assign(this, { x, y, id, up: 1, k });
    if (this.id !== id) { this.id = id; this.up = 0; }
    const near = 1 - Math.exp(-passed * 14);
    this.x += (x - this.x) * near; this.y += (y - this.y) * near;
    // it takes hold only when it is there
    if (Math.hypot(x - this.x, y - this.y) < 2) this.up = Math.min(1, this.up + passed * 7);
  }
  /** How far it has lifted this one. */
  lifted(id: string): number { return id === this.id ? Math.round(this.up * LIFT) : 0; }
  private get hook(): { x: number; y: number } { return { x: Math.round(this.x), y: Math.round(this.y) - this.lifted(this.id) }; }

  /** Mast and boom, behind the scaffold. `foot`: the ground. */
  draw(g: G, mast: number, from: number, foot: number, view: View): void {
    const boom = -BOOM, { x } = this.hook;
    lattice(g, mast, boom + 8, 8, foot - boom - 8);
    lattice(g, from, boom, mast + 20 - from, 6);
    // the top, its two ropes, the weight at the back, and a red light for whoever flies by
    px(g, T.outline, mast + 1, boom - 8, 6, 9); px(g, COLOR.gold, mast + 2, boom - 7, 4, 8);
    rope(g, T.line, mast + 2, boom - 7, Math.max(from + 6, mast - 90), boom - 1); rope(g, T.line, mast + 5, boom - 7, mast + 17, boom - 1);
    px(g, T.outline, mast + 11, boom + 5, 9, 9); px(g, T.mid, mast + 12, boom + 6, 7, 7); px(g, T.light, mast + 12, boom + 6, 7, 1);
    if (view.calm || view.time % 2 < 1) px(g, COLOR.red, mast + 3, boom - 9, 2, 2);
    // the cabin
    px(g, T.outline, mast - 3, boom + 7, 13, 11); px(g, COLOR.gold, mast - 2, boom + 8, 11, 9); px(g, PAPER.lit.pencil, mast - 1, boom + 10, 6, 4); px(g, COLOR.night, mast + 1, boom + 12, 2, 2);
    // the trolley
    px(g, T.outline, x - 6, boom + 4, 13, 6); px(g, COLOR.gold, x - 5, boom + 5, 11, 4); ditherRect(g, { x: x - 5, y: boom + 7, w: 11, h: 2 }, COLOR.night, 0.5);
  }
  /** In front of the walls, behind the planks. */
  drawCable(g: G): void {
    const { x, y } = this.hook, from = -BOOM + 9, h = Math.max(0, y - from);
    px(g, T.outline, x - 1, from, 3, h);
    px(g, T.edge, x, from, 1, h);
  }
  /** With ropes to both ends of the piece, or open when there is only a plan to point at. */
  drawHook(g: G, t: Thing, there: boolean): void {
    const { x, y } = this.hook, { left, right } = reachOf(t), holds = there && this.up > 0;
    if (holds) for (const to of [x - Math.max(3, left - 3), x + Math.max(3, right - 4)]) rope(g, T.edge, x, y + 2, to, y + 2 + ROPES);
    px(g, T.outline, x - 4, y - 5, 9, 7); px(g, COLOR.gold, x - 3, y - 4, 7, 5); px(g, COLOR.night, x - 1, y - 3, 3, 1); px(g, COLOR.night, x - 1, y - 1, 3, 1);
    if (holds) return;
    px(g, T.outline, x - 2, y + 1, 6, 5);
    px(g, T.edge, x, y + 1, 1, 2); px(g, T.edge, x + 2, y + 2, 1, 2); px(g, T.edge, x - 1, y + 4, 3, 1); px(g, T.edge, x - 1, y + 3, 1, 1);
  }
}

// ── What lies around ──────────────────────────────────────────────────────

export function cone(g: G, x: number, y: number): void {
  px(g, COLOR.night, x - 1, y - 3, 11, 3); px(g, COLOR.orange, x, y - 2, 9, 1);
  for (let i = 0; i < 9; i++) {
    const w = 7 - 2 * Math.floor(i / 3), from = x + 4 - (w >> 1);
    px(g, COLOR.night, from - 1, y - 3 - i, w + 2, 1); px(g, i > 2 && i < 6 ? COLOR.ink : COLOR.orange, from, y - 3 - i, w, 1);
  }
}
export function barrier(g: G, x: number, y: number, w: number): void {
  for (const at of [x + 3, x + w - 6]) { tube(g, at, y - 14, 14); px(g, T.outline, at - 3, y - 2, 9, 2); }
  for (const at of [y - 17, y - 9]) { px(g, T.outline, x - 1, at - 1, w + 2, 7); striped(g, x, at, w, 5); }
}
/** Bricks on a pallet. */
export function heap(g: G, x: number, y: number, rows: number): void {
  for (let row = 0; row < rows; row++) for (let i = 0; i < (row === rows - 1 ? 3 : 4); i++) {
    const bx = x + i * 8 + (row % 2 ? 2 : 0), by = y - 3 - (row + 1) * 5;
    px(g, T.outline, bx - 1, by - 1, 9, 6); px(g, BRICK.light, bx, by, 7, 4); px(g, BRICK.face, bx, by + 3, 7, 1);
  }
  px(g, T.outline, x - 2, y - 4, 36, 4); px(g, WOOD.face, x - 1, y - 3, 34, 1);
  for (const at of [0, 14, 28]) px(g, WOOD.gap, x + at, y - 2, 4, 2);
}
