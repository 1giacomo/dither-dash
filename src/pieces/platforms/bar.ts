import type { Rect, Vec } from '../../core/types';
import { PLANK } from './common';
import { at, paint } from './look';
import { look } from './material';

/** Steeper than this and the bar lets go, except near its top. Up to here one can stand, walk and run on it. */
const STEEP = Math.sin((70 * Math.PI) / 180);
/** This many boxes at the top always hold: whoever has nearly made it is carried over. */
const TOP_BOXES = 3;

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

/** Which of `count` boxes can you stand on? On a steep bar only those at the top. */
export function holding(count: number, angle: number): (i: number) => boolean {
  const sin = Math.sin(angle);
  if (Math.abs(sin) < STEEP) return () => true;
  return i => (sin > 0 ? i : count - 1 - i) < TOP_BOXES;
}

/**
 * A bar of planks or blocks, turned around (cx, cy). Its outline is that of the
 * boxes one can stand on, its texture turns with it.
 */
export function drawBar(g: CanvasRenderingContext2D, c: Vec, length: number, size: number, angle: number, holds: (i: number) => boolean): void {
  const boxes = barBoxes(c.x, c.y, length, size, angle).map(b => ({ x: Math.round(b.x), y: Math.round(b.y) }));
  const left = Math.min(...boxes.map(b => b.x)), high = Math.min(...boxes.map(b => b.y));
  const w = Math.max(...boxes.map(b => b.x)) + size - left;
  const columns = Array.from({ length: w }, (_, x) => {
    let first = -1, bottom = -Infinity;
    boxes.forEach((b, i) => {
      if (left + x < b.x || left + x >= b.x + size) return;
      if (first < 0 || b.y < boxes[first]!.y) first = i;
      bottom = Math.max(bottom, b.y + size);
    });
    return { top: boxes[first]!.y - high, bottom: bottom - high, holds: holds(first) };
  });
  const { plank, block } = look(), flip = Math.cos(angle) < 0 ? -1 : 1, cos = Math.cos(angle) * flip, sin = Math.sin(angle) * flip;
  const keep = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
  at(g, left, high, () => paint(g, {
    w, top: x => columns[x]!.top, bottom: x => columns[x]!.bottom, holds: x => columns[x]!.holds,
  }, (x, y) => {
    const dx = left + x + 0.5 - c.x, dy = high + y + 0.5 - c.y;
    // rows 0 to 2 belong to the edge, which stays on top while the texture turns
    const along = keep(dx * cos + dy * sin + length / 2 - 0.5, length - 1), deep = Math.max(3, keep(dy * cos - dx * sin + size / 2 - 0.5, size - 1));
    return size > PLANK ? block(along, deep, length, size, 0, 'courses') : plank(along, deep, length, size, 0);
  }));
}
