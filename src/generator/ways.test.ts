import { describe, expect, it } from 'vitest';
import type { InputFrame, Vec } from '../core/types';
import { pack, unpack } from './tape';
import { along, lengthOf, sameWay, stretch, unlike } from './ways';

/** From (20, 200) to (420, 200), over a hill of this height in the middle. */
const over = (height: number, wobble = 0): Vec[] =>
  Array.from({ length: 201 }, (_, i) => ({ x: 20 + i * 2, y: 200 - height * Math.sin((i / 200) * Math.PI) + wobble * Math.sin(i / 3) }));

describe('two ways', () => {
  it('are the same when they only differ a little', () => {
    expect(sameWay(over(60), over(60, 8))).toBe(true);
    expect(sameWay(over(60), over(70))).toBe(true);
    expect(unlike(over(60), over(60))).toBe(0);
  });
  it('are different when one goes over what the other goes under', () => {
    expect(sameWay(over(0), over(120))).toBe(false);
    expect(unlike(over(0), over(120))).toBeGreaterThan(0.5);
  });
  it('are not compared by how long somebody stood around', () => {
    const path = over(60), slow = path.flatMap((p, i) => (i === 100 ? Array<Vec>(500).fill(p) : [p]));
    expect(sameWay(path, slow)).toBe(true);
    expect(lengthOf(slow)).toBeCloseTo(lengthOf(path));
  });
  it('have an area around them, also above the screen', () => {
    const near = along([{ x: 100, y: -30 }], 24);
    expect(near(110, -20)).toBe(true);
    expect(near(160, -30)).toBe(false);
  });
  it('can be cut into stretches by length', () => {
    const part = stretch(over(0), 0.25, 0.75);
    expect(part[0]!.x).toBeCloseTo(120, -1);
    expect(part[part.length - 1]!.x).toBeCloseTo(320, -1);
  });
});

describe('recorded keys', () => {
  it('come back as they were', () => {
    const key = (n: number): InputFrame => ({ left: n % 3 === 0, right: n % 3 === 1, up: false, down: n % 7 === 0, jump: n % 2 === 0, run: n > 4 });
    const inputs = Array.from({ length: 90 }, (_, i) => key(i >> 3));
    expect(unpack(pack(inputs))).toEqual(inputs);
    expect(pack(inputs).length).toBeLessThan(26);
    expect(unpack(pack([]))).toEqual([]);
  });
});
