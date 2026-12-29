import { describe, expect, it } from 'vitest';
import { beside, rowStart } from './select';

const PITCH = 30, WIDE = 345;
/** Where the frame of the chosen one begins and ends in the row. */
const seen = (count: number, chosen: number, wide = WIDE) => {
  const x = rowStart(count, chosen, wide) + chosen * PITCH;
  return [x, x + PITCH] as const;
};

describe('the row of characters', () => {
  it('stands still in the middle while everybody fits', () => {
    const starts = new Set([0, 1, 2, 3, 4, 5].map(i => rowStart(6, i, WIDE)));
    expect([...starts]).toEqual([Math.floor((WIDE - 180) / 2)]);
  });
  it('always shows the chosen one, however many there are and however narrow it is', () => {
    for (const count of [6, 12, 75]) for (const wide of [90, 200, WIDE]) for (let i = 0; i < count; i++) {
      const [from, to] = seen(count, i, wide);
      expect(from, `${i} of ${count}`).toBeGreaterThanOrEqual(0);
      expect(to).toBeLessThanOrEqual(wide);
    }
  });
  it('has the chosen one in the middle of a long row, and no gap at its ends', () => {
    expect(Math.abs(seen(75, 40)[0] + PITCH / 2 - WIDE / 2)).toBeLessThanOrEqual(1);
    expect(rowStart(75, 0, WIDE)).toBe(0);
    expect(rowStart(75, 74, WIDE)).toBe(WIDE - 75 * PITCH);
  });
  it('goes round and round', () => {
    expect([beside(6, 5, 1), beside(6, 0, -1), beside(6, 2, 1), beside(1, 0, 1), beside(0, 0, 1)]).toEqual([0, 5, 3, 0, -1]);
  });
});
