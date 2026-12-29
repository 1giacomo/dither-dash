import { PLAYER_H, PLAYER_W } from '../core/constants';
import { bayer } from '../design/dither';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';

/** What a pixel can be. NIGHT is the dark outline of the world. DUST is the only warm one and never part of the body. */
export const CLEAR = 0, MAIN = 1, SHADE = 2, INK = 3, NIGHT = 4, DUST = 5;

/** The two colours that differ between characters. */
export interface Tint { color: string; shade: string }

/**
 * Letters in a sprite. a…e go from the main colour to its shade, dithered on
 * the way: a = all main, c = half and half, e = all shade.
 */
const SHADES = 'abcde';
const LETTERS: Record<string, number> = { w: INK, n: NIGHT };

/** The colour of one pixel for a letter. l = half ink, for pale fur. x = cut a hole. */
export function toneAt(letter: string, x: number, y: number): number {
  if (letter === 'l') return bayer(x & 7, y & 7) < 0.5 ? INK : MAIN;
  if (letter === 'x') return CLEAR;
  const shade = SHADES.indexOf(letter);
  return shade < 0 ? LETTERS[letter]! : bayer(x & 7, y & 7) < shade / 4 ? SHADE : MAIN;
}

// room for tails, ears and wings around the 10 × 14 collision box
const LEFT = -30, TOP = -17, W = 60, H = 42;

/** How far row `y` moves forward when the head (14 rows above the pivot) leans by `by`. */
export const tilt = (y: number, pivot: number, by: number): number => Math.round((by * Math.max(0, pivot - y)) / 14);

/**
 * A small picture of one moment of a character, always looking right. (0, 0)
 * is the top left of the collision box, so the feet stand on row 13. Plain
 * numbers, no canvas: poses can be tested, taken apart (dying) and enlarged.
 */
export class Frame {
  private cells = new Uint8Array(W * H);

  get(x: number, y: number): number {
    const col = x - LEFT, row = y - TOP;
    return col < 0 || row < 0 || col >= W || row >= H ? CLEAR : this.cells[row * W + col]!;
  }
  set(x: number, y: number, value: number): void {
    const col = x - LEFT, row = y - TOP;
    if (col >= 0 && row >= 0 && col < W && row < H) this.cells[row * W + col] = value;
  }
  each(visit: (x: number, y: number, value: number) => void): void {
    for (let i = 0; i < this.cells.length; i++) {
      if (this.cells[i]) visit(LEFT + (i % W), TOP + Math.floor(i / W), this.cells[i]!);
    }
  }

  /** Put a sprite's top left corner at (x, y). Dots leave what is there. */
  stamp(rows: readonly string[], x: number, y: number): void {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const letter = row[i]!;
        if (letter === '.') continue;
        this.set(x + i, y + j, toneAt(letter, i, j));
      }
    });
  }
  line(x0: number, y0: number, x1: number, y1: number, value: number): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      this.set(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), value);
    }
  }
  /** A filled circle. With `under`, its lower part takes that tone. */
  disc(cx: number, cy: number, r: number, letter: string, under = letter): void {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.3) this.set(x, y, toneAt(y - cy > r * 0.25 ? under : letter, x, y));
    }
  }
  /** Points joined by a line of the given thickness: tails, necks, arms. */
  path(points: readonly (readonly [number, number])[], thick: number, letter: string): void {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!;
      const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1));
      for (let s = 0; s <= steps; s++) {
        const x = Math.round(x0 + ((x1 - x0) * s) / steps), y = Math.round(y0 + ((y1 - y0) * s) / steps);
        for (let j = 0; j < thick; j++) for (let k = 0; k < thick; k++) this.set(x + k, y + j, toneAt(letter, x + k, y + j));
      }
    }
  }
  /** Nose up (+) or down (-): columns move further the further they are from the middle. */
  pitch(by: number): void {
    if (!by) return;
    const old = this.cells.slice();
    for (let col = 0; col < W; col++) {
      const up = Math.round((by * (LEFT + col - 4)) / 10);
      for (let row = 0; row < H; row++) this.cells[row * W + col] = row + up < 0 || row + up >= H ? CLEAR : old[(row + up) * W + col]!;
    }
  }
  /** Looking the other way, around the middle of the collision box. */
  mirrored(): Frame {
    const out = new Frame();
    this.each((x, y, value) => out.set(PLAYER_W - 1 - x, y, value));
    return out;
  }
  /** Slide some rows sideways, or tear them off by more. */
  slip(from: number, to: number, by: number): void {
    if (!by) return;
    const old = this.cells.slice();
    for (let row = Math.max(0, from - TOP); row <= Math.min(H - 1, to - TOP); row++) for (let col = 0; col < W; col++) {
      this.cells[row * W + col] = col - by < 0 || col - by >= W ? CLEAR : old[row * W + col - by]!;
    }
  }
  /** Quarter turn, so that what stood on the ground stands on the wall ahead (x = 10). */
  ontoWall(): Frame {
    const out = new Frame();
    this.each((x, y, value) => out.set(y - PLAYER_H + PLAYER_W, 11 - x, value));
    return out;
  }
  /** Upside down inside the collision box. */
  flipped(): Frame {
    const out = new Frame();
    this.each((x, y, value) => out.set(x, PLAYER_H - 1 - y, value));
    return out;
  }
  /** A dithered shadow of another picture, behind what is already here. */
  ghost(other: Frame, dx: number, dy: number, amount: number): void {
    other.each((x, y, value) => {
      if (value !== NIGHT && !this.get(x + dx, y + dy) && bayer((x + dx) & 7, (y + dy) & 7) < amount) this.set(x + dx, y + dy, SHADE);
    });
  }
  /** Lay another picture on top. */
  add(other: Frame, dx = 0, dy = 0): void {
    other.each((x, y, value) => this.set(x + dx, y + dy, value));
  }
  /** Grow (or shrink) by repeating (or dropping) rows at `y`. Everything below stays put. */
  stretch(y: number, by: number): void {
    if (!by) return;
    const old = this.cells.slice();
    for (let row = 0; row < y - TOP; row++) {
      const from = by > 0 ? Math.min(row + by, y - TOP) : row + by;
      for (let col = 0; col < W; col++) this.cells[row * W + col] = from < 0 ? CLEAR : old[from * W + col]!;
    }
  }
  /** Tip over: the head moves `by` pixels forward, row `pivot` and below stay put. */
  lean(pivot: number, by: number): void {
    if (!by) return;
    const old = this.cells.slice();
    for (let row = 0; row < pivot - TOP; row++) {
      const shift = tilt(TOP + row, pivot, by);
      for (let col = 0; col < W; col++) {
        this.cells[row * W + col] = col - shift < 0 || col - shift >= W ? CLEAR : old[row * W + col - shift]!;
      }
    }
  }
  /** Nothing further ahead than column `beside` next to the collision box, or `above` over it. */
  cut(beside: number, above: number): void {
    for (let row = 0; row < H; row++) this.cells.fill(CLEAR, row * W + (row + TOP < 0 ? above : beside) + 1 - LEFT, (row + 1) * W);
  }
  /** Nothing shows below the ground. */
  ground(): void { this.cells.fill(CLEAR, (PLAYER_H - TOP) * W); }
  /** A dark rim keeps the character readable in front of every sky. Never below `floor`, the feet. */
  outline(floor = PLAYER_H): void {
    const { cells } = this, rim: number[] = [], end = Math.min(H, floor - TOP) * W;
    for (let i = 0; i < end; i++) {
      if (cells[i]) continue;
      const col = i % W;
      if ((col > 0 && cells[i - 1]) || (col < W - 1 && cells[i + 1]) || cells[i - W] || cells[i + W]) rim.push(i);
    }
    for (const i of rim) cells[i] = NIGHT;
  }

  /** Draw with the collision box at (x, y), which must be whole pixels. */
  paint(g: CanvasRenderingContext2D, x: number, y: number, facing: 1 | -1, tint: Tint): void {
    const paints = [, tint.color, tint.shade, COLOR.ink, T.outline, COLOR.dim];
    for (let row = 0; row < H; row++) for (let col = 0; col < W; col++) {
      const value = this.cells[row * W + col]!;
      if (!value) continue;
      let wide = 1;
      while (col + wide < W && this.cells[row * W + col + wide] === value) wide++;
      g.fillStyle = paints[value]!;
      g.fillRect(x + (facing > 0 ? LEFT + col : PLAYER_W - LEFT - col - wide), y + TOP + row, wide, 1);
      col += wide - 1;
    }
  }
}
