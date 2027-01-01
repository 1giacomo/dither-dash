import { describe, expect, it } from 'vitest';
import { HIGH } from '../characters/select';
import { PICTURE } from './controls-picture';
import { menuSizes, pictureSize } from './menu-fit';

describe('the sizes in the menu', () => {
  it.each([1, 1.25, 1.5, 2, 3])('are whole screen pixels and fit, at %f screen pixels per CSS pixel', dpr => {
    // phones have at least 1.5 screen pixels, and no other window gets narrower than this
    for (let width = dpr === 1 ? 440 : 360; width < 2600; width += 97) for (let room = 80; room < 1300; room += 61) {
      const s = menuSizes(width, room, dpr);
      for (const size of [s.big, s.small]) expect(size * dpr).toBeCloseTo(Math.round(size * dpr), 6);
      expect(s.big * HIGH).toBeLessThanOrEqual(room + 1e-6);
      expect(s.small).toBeLessThan(s.big * 0.6);
      // the neighbours still peek in: whoever is in the middle takes about 26 pixels
      expect(s.big * 26).toBeLessThan(width * 0.6);
    }
  });
  it('make one character huge', () => {
    const { big, small } = menuSizes(1440, 700, 2);
    expect(big * HIGH).toBeGreaterThan(600);
    expect(big).toBeGreaterThanOrEqual(2 * small);
  });
  it('never vanish, however little room there is', () => { expect(menuSizes(300, 20, 1).big).toBeGreaterThan(0); });
});

describe('the picture of the controls', () => {
  it.each([1, 1.25, 2, 3])('gets as big as there is room, in whole screen pixels, at %f screen pixels per CSS pixel', dpr => {
    for (let width = 320; width < 2600; width += 97) for (let room = 130; room < 1300; room += 61) {
      const size = pictureSize(width, room, PICTURE, dpr), px = size * dpr;
      expect(px).toBeCloseTo(Math.round(px), 6);
      if (px > 1.5) expect([size * PICTURE.w <= width + 1e-6, size * PICTURE.h <= room + 1e-6]).toEqual([true, true]);
    }
  });
});
