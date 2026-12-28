import type { Rect } from '../../core/types';
import { COLOR } from '../../design/palette';
import { px } from './look';

/** Steeper than this and you slide off, because the steps get higher than a foot can climb. */
const STEEP = (40 * Math.PI) / 180;

/** A bar that can be turned to any angle, made of small upright boxes in a row. */
export function barBoxes(cx: number, cy: number, length: number, size: number, angle: number): Rect[] {
  const count = Math.ceil(length / size), gap = (length - size) / (count - 1);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  return Array.from({ length: count }, (_, i) => {
    const out = i * gap - (length - size) / 2;
    return { x: cx + out * cos - size / 2, y: cy + out * sin - size / 2, w: size, h: size };
  });
}

/** Can you stand on box `i` of `count`? On a steep bar only on the very top. */
export function holds(i: number, count: number, angle: number): boolean {
  const slope = Math.abs(Math.asin(Math.sin(angle)));
  return slope < STEEP || i === (Math.sin(angle) > 0 ? 0 : count - 1);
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
