import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../core/constants';
import { levelScale } from './size';

describe('the size of the level', () => {
  it.each([1, 1.25, 2, 3])('is whole pixels and never sticks out, at %f screen pixels per CSS pixel', dpr => {
    for (let width = 320; width < 2600; width += 97) for (let height = 240; height < 1500; height += 61) {
      const scale = levelScale(width, height, dpr);
      if (scale >= 1) expect(scale).toBe(Math.floor(scale));
      expect(WIDTH * scale / dpr).toBeLessThanOrEqual(width + 1e-6);
      expect(HEIGHT * scale / dpr).toBeLessThanOrEqual(height + 1e-6);
    }
  });
  it('stays a size where there is no room at all', () => {
    expect(levelScale(0, 0, 1)).toBeGreaterThan(0);
  });
});
