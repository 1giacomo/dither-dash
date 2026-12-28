import type { Rect } from '../../core/types';
import { COLOR } from '../../design/palette';
import { px } from './look';

/** Steeper than this and you slide off, because the steps get higher than a foot can climb. */
const STEEP = Math.sin((40 * Math.PI) / 180);

/** How far the middle of each box is from the middle of the bar. */
export function barSpots(length: number, size: number): number[] {
  const count = Math.ceil(length / size), gap = (length - size) / (count - 1);
  return Array.from({ length: count }, (_, i) => i * gap - (length - size) / 2);
}

/** A bar that can be turned to any angle, made of small upright boxes in a row. */
export function barBoxes(cx: number, cy: number, length: number, size: number, angle: number): Rect[] {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return barSpots(length, size).map(out =>
    ({ x: cx + out * cos - size / 2, y: cy + out * sin - size / 2, w: size, h: size }));
}

/** Which of `count` boxes can you stand on? On a steep bar only the very top one. */
export function holding(count: number, angle: number): (i: number) => boolean {
  const sin = Math.sin(angle), top = sin > 0 ? 0 : count - 1;
  return Math.abs(sin) < STEEP ? () => true : i => i === top;
}

/** One closed shape out of many boxes, with gold only on those that hold you. */
export function drawBar(g: CanvasRenderingContext2D, boxes: readonly Rect[], gold: (i: number) => boolean): void {
  const at = boxes.map(b => ({ x: Math.round(b.x), y: Math.round(b.y), w: b.w, h: b.h }));
  for (const [color, less] of [[COLOR.crimson, 0], [COLOR.red, 1], [COLOR.orange, 3]] as const) {
    for (const b of at) px(g, color, b.x, b.y, b.w, b.h - less);
  }
  const left = Math.min(...at.map(b => b.x)), right = Math.max(...at.map(b => b.x + b.w));
  for (let x = left; x < right; x++) {
    let top = -1;
    at.forEach((b, i) => { if (x >= b.x && x < b.x + b.w && (top < 0 || b.y < at[top]!.y)) top = i; });
    if (top >= 0 && gold(top)) px(g, COLOR.gold, x, at[top]!.y, 1, 2);
  }
}
