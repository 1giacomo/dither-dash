import { describe, expect, it } from 'vitest';
import { HIGH } from '../characters/select';
import { HEIGHT, WIDTH } from '../core/constants';
import { SHRINK } from '../maps/picture';
import { menuSizes } from './menu-fit';

const wide = WIDTH / SHRINK, high = HEIGHT / SHRINK;

describe('the sizes in the menu', () => {
  it.each([1, 1.25, 1.5, 2, 3])('are whole screen pixels and fit, at %f screen pixels per CSS pixel', dpr => {
    // phones have at least 1.5 screen pixels, and no other window gets narrower than this
    for (let width = dpr === 1 ? 440 : 360; width < 2600; width += 97) for (let room = 280; room < 1300; room += 61) {
      const s = menuSizes(width, room, dpr);
      for (const size of [s.map, s.big, s.small]) expect(size * dpr).toBeCloseTo(Math.round(size * dpr), 6);
      expect(s.map * high + s.big * HIGH).toBeLessThanOrEqual(room + 1e-6);
      // the neighbours still peek in
      expect(s.map * wide).toBeLessThan(width * 0.9);
      expect(s.small).toBeLessThan(s.big * 0.6);
    }
  });
  it('make one picture huge and one character by far the biggest', () => {
    const { map, big, small } = menuSizes(1440, 700, 2);
    expect(map * wide).toBeGreaterThan(1440 * 0.4);
    expect(big).toBeGreaterThanOrEqual(2 * small);
    expect(big).toBeGreaterThan(5);
  });
});
