import { describe, expect, it } from 'vitest';
import type { Group } from './groups';
import { Camera, edgeOf, middleOf, nearest, plan, type Rules, type Spot } from './plan';

const group = (id: string, size: number, name: string | null = id): Group => ({ id, name, who: Array.from({ length: size }, (_, i) => `${id}${i}`) });
const RULES: Rules = { slot: 36, wall: 3, floor: 53, above: 46, room: 414, h: 210 };
const many = Array.from({ length: 17 }, (_, i) => group(`g${i}`, 3 + (i % 4)));

describe('a building', () => {
  it('is as big as fits, and gets smaller when it grows', () => {
    const small = plan([group('a', 2, null)], RULES), big = plan(many, RULES);
    expect(small.k).toBeGreaterThan(big.k);
    expect((small.high + RULES.above) * small.k).toBeLessThanOrEqual(RULES.h);
    expect(big.k).toBe(1);
  });
  it('begins on the ground floor, and whoever comes later is on top', () => {
    const { cells, high } = plan(many, RULES), floors = cells.map(c => (high - c.y) / RULES.floor);
    expect(cells.map(c => c.group.id)).toEqual(many.map(g => g.id));
    expect(floors[0]).toBe(1);
    expect(floors).toEqual([...floors].sort((a, b) => a - b));
  });
  it('fills every floor from wall to wall, and nobody stands in two rooms', () => {
    const { cells, wide } = plan(many, RULES);
    for (const y of new Set(cells.map(c => c.y))) {
      let x = RULES.wall;
      for (const c of cells.filter(c => c.y === y)) { expect(c.x).toBe(x); x += c.w + RULES.wall; }
      expect(x).toBe(wide);
    }
  });
  it('gives everybody in a room the same place, up to its end', () => {
    const cell = { group: group('a', 3), x: 10, y: 0, w: 100 };
    expect([0, 1, 2, 3].map(i => edgeOf(cell, i))).toEqual([10, 43, 77, 110]);
    for (let i = 0; i < 3; i++) { expect(middleOf(cell, i)).toBeGreaterThan(edgeOf(cell, i)); expect(middleOf(cell, i)).toBeLessThan(edgeOf(cell, i + 1)); }
  });
});

describe('the arrow keys', () => {
  const spot = (id: string, x: number, y: number, w = 20): Spot => ({ id, x, y, w, h: 50 });
  const spots = [spot('a', 0, 100), spot('b', 20, 100), spot('c', 60, 100), spot('up', 14, 50, 30), spot('far', 60, 50), spot('@back', 10, 160)];
  const to = (from: string, way: 'left' | 'right' | 'up' | 'down') => nearest(spots, from, way)?.id;
  it('lead to the next one on the same floor', () => {
    expect([to('a', 'right'), to('b', 'right'), to('c', 'right'), to('b', 'left'), to('a', 'left')]).toEqual(['b', 'c', undefined, 'a', undefined]);
  });
  it('lead straight up and down, and never to a button', () => {
    expect([to('a', 'up'), to('c', 'up'), to('up', 'down'), to('up', 'up'), to('b', 'down')]).toEqual(['up', 'far', 'b', undefined, undefined]);
  });
});

describe('the view of a high building', () => {
  it('follows the chosen one, and never leaves the building', () => {
    const camera = new Camera();
    expect(camera.look(500, 200, 1000, 0, false)).toBe(400);
    expect(camera.look(20, 200, 1000, 0.05, false)).toBeGreaterThan(0);
    expect(camera.look(20, 200, 1000, 0, true)).toBe(0);
    expect(camera.look(990, 200, 1000, 0, true)).toBe(800);
    expect(camera.look(50, 200, 100, 0, true)).toBe(0);
  });
  it('can be pushed, but not out of it, until somebody else is chosen', () => {
    const camera = new Camera();
    camera.push(100);
    expect(camera.look(500, 200, 1000, 0, true)).toBe(500);
    camera.push(9000);
    expect(camera.look(500, 200, 1000, 0, true)).toBe(800);
    camera.push(-50);
    expect(camera.look(500, 200, 1000, 0, true)).toBe(750);
    camera.settle();
    expect(camera.look(500, 200, 1000, 0, true)).toBe(400);
  });
});
