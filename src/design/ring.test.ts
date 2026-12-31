import { describe, expect, it } from 'vitest';
import { beside, slide, wayTo } from './ring';

describe('leafing through a ring', () => {
  it('goes round and round', () => {
    expect([beside(6, 5, 1), beside(6, 0, -1), beside(6, 2, 1), beside(1, 0, 1), beside(0, 0, 1)]).toEqual([0, 5, 3, 0, -1]);
  });
  it('takes the shorter way, also over the end', () => {
    expect([wayTo(18, 0, 1), wayTo(18, 0, 17), wayTo(18, 17, 0), wayTo(18, 3, 3), wayTo(2, 0, 1), wayTo(18, 17.5, 0)]).toEqual([1, -1, 1, 0, 1, 0.5]);
  });
  it('slides to its place, never away from it, and arrives', () => {
    for (const [from, to] of [[0, 17], [17, 0], [2, 7]] as const) {
      let at: number = from, far = Math.abs(wayTo(18, at, to));
      for (let i = 0; i < 90; i++) {
        at = slide(18, at, to, 1 / 60, false);
        expect(at).toBeGreaterThanOrEqual(0);
        expect(at).toBeLessThan(18);
        expect(Math.abs(wayTo(18, at, to))).toBeLessThanOrEqual(far);
        far = Math.abs(wayTo(18, at, to));
      }
      expect(at).toBe(to);
    }
  });
  it('jumps for whoever wants less motion', () => { expect(slide(18, 2, 9, 1 / 60, true)).toBe(9); });
});
