import { describe, expect, it } from 'vitest';
import { nextTo } from './focus';

/** Six portraits, then maps in rows of five with three in the last, then two buttons: like the menu. */
const row = (count: number, y: number, w: number, h: number) => Array.from({ length: count }, (_, i) => ({ x: i * (w + 8), y, w, h }));
const boxes = [...row(6, 0, 160, 100), ...row(5, 150, 190, 90), ...row(5, 248, 190, 90), ...row(3, 346, 190, 90), { x: 0, y: 460, w: 160, h: 36 }, { x: 168, y: 460, w: 110, h: 36 }];
const go = (at: number, way: Parameters<typeof nextTo>[0]) => nextTo(way, boxes[at]!, boxes);

describe('moving through the menu', () => {
  it('goes along a row and stops at its end', () => {
    expect(go(0, 'right')).toBe(1);
    expect(go(1, 'left')).toBe(0);
    expect(go(0, 'left')).toBe(-1);
    expect(go(5, 'right')).toBe(-1);
    expect(go(19, 'right')).toBe(20);
  });
  it('goes to the row above or below, as straight as it can', () => {
    expect(go(0, 'down')).toBe(6);
    expect(go(8, 'down')).toBe(13);
    expect(go(13, 'up')).toBe(8);
    expect(go(6, 'up')).toBe(0);
    expect(go(16, 'down')).toBe(19);
    expect(go(19, 'up')).toBe(16);
    expect(go(2, 'up')).toBe(-1);
    expect(go(20, 'down')).toBe(-1);
  });
  it('finds the end of a shorter row', () => { expect(go(15, 'down')).toBe(18); });
  it('gets from everywhere to everywhere', () => {
    const seen = new Set([0]), todo = [0];
    for (let at = todo.pop(); at !== undefined; at = todo.pop()) for (const way of ['left', 'right', 'up', 'down'] as const) {
      const next = go(at, way);
      if (next >= 0 && !seen.has(next)) { seen.add(next); todo.push(next); }
    }
    expect(seen.size).toBe(boxes.length);
  });
});
