import { describe, expect, it } from 'vitest';
import { spotAt } from './select';

describe('the characters to choose from', () => {
  it('have the chosen one in the middle, by far the biggest', () => {
    expect(spotAt(0, 16, 7)).toEqual({ x: 0, size: 16 });
    for (const away of [-3, -2, -1, 1, 2, 3]) expect(spotAt(away, 16, 7).size).toBe(7);
  });
  it('stand to both sides alike, and never in each other', () => {
    for (const [big, small] of [[16, 7], [7, 3], [27, 12]] as const) for (let away = 0; away < 6; away++) {
      const here = spotAt(away, big, small), next = spotAt(away + 1, big, small);
      expect(spotAt(-away, big, small).x + here.x).toBe(0);
      // bodies are 10 pixels wide, ears and tails need a bit more
      expect(next.x - here.x).toBeGreaterThanOrEqual(8 * (here.size + next.size));
    }
  });
  it('grow in whole pixels on the way to the middle', () => {
    let size = Infinity, x = -1;
    for (let away = 0; away <= 2; away += 0.05) {
      const spot = spotAt(away, 16, 7);
      expect(Number.isInteger(spot.size) && Number.isInteger(spot.x)).toBe(true);
      expect(spot.size).toBeLessThanOrEqual(size);
      expect(spot.x).toBeGreaterThanOrEqual(x);
      ({ size, x } = spot);
    }
  });
});
