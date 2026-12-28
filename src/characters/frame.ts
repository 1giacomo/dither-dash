import { PLAYER_H, PLAYER_W } from '../core/constants';
import { bayer } from '../design/dither';
import { COLOR } from '../design/palette';

/** What a pixel can be. DUST is the only warm one and never part of the body. */
export const CLEAR = 0, MAIN = 1, SHADE = 2, INK = 3, NIGHT = 4, DUST = 5;

/** The two colours that differ between characters. */
export interface Tint { color: string; shade: string }

/**
 * Letters in a sprite. a…e go from the main colour to its shade, dithered on
 * the way: a = all main, c = half and half, e = all shade.
 */
const SHADES = 'abcde';
const LETTERS: Record<string, number> = { w: INK, n: NIGHT };

const LEFT = -9, TOP = -12, W = 28, H = PLAYER_H - TOP;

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
        const shade = SHADES.indexOf(letter);
        this.set(x + i, y + j, shade < 0 ? LETTERS[letter]! : bayer(i, j) < shade / 4 ? SHADE : MAIN);
      }
    });
  }
  line(x0: number, y0: number, x1: number, y1: number, value: number): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      this.set(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), value);
    }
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
  /** A dark rim keeps the character readable in front of orange and gold. Never below the feet. */
  outline(): void {
    const rim: [number, number][] = [];
    for (let y = TOP; y < PLAYER_H; y++) for (let x = LEFT; x < LEFT + W; x++) {
      if (!this.get(x, y) && (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1))) rim.push([x, y]);
    }
    for (const [x, y] of rim) this.set(x, y, NIGHT);
  }

  /** Draw with the collision box at (x, y), which must be whole pixels. */
  paint(g: CanvasRenderingContext2D, x: number, y: number, facing: 1 | -1, tint: Tint): void {
    const paints = [, tint.color, tint.shade, COLOR.ink, COLOR.night, COLOR.dim];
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
