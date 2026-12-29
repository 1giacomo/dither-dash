import { describe, expect, it } from 'vitest';
import { fitPictures } from './select';

describe('the pictures of the maps', () => {
  it('stand in two rows where there is room, as big as they can', () => {
    expect(fitPictures(13, 1134, 2, 128)).toEqual({ scale: 1, perRow: 7 });
    expect(fitPictures(13, 1134, 1, 128)).toEqual({ scale: 1, perRow: 7 });
    expect(fitPictures(13, 1700, 2, 128)).toEqual({ scale: 1.5, perRow: 7 });
    expect(fitPictures(13, 1134, 2, 160).perRow).toBe(7);
  });
  it('take more rows in a small window, before they get too small to hit', () => {
    const { scale, perRow } = fitPictures(13, 340, 2, 128);
    expect(perRow).toBe(4);
    expect(128 * scale).toBeGreaterThanOrEqual(64);
  });
  it.each([1, 1.25, 1.5, 2, 3])('keep square pixels and stay inside, at %f screen pixels per CSS pixel', dpr => {
    for (const wide of [80, 128, 160]) for (let room = 200; room < 2000; room += 37) {
      const { scale, perRow } = fitPictures(13, room, dpr, wide);
      expect(scale * dpr).toBeCloseTo(Math.round(scale * dpr), 6);
      if (perRow > 1) expect(perRow * (wide * scale + 4) + (perRow - 1) * 6).toBeLessThanOrEqual(room + 1e-6);
    }
  });
});
