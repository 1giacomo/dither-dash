import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../core/constants';
import { DEEPEST, fitLevel } from './size';

describe('the picture in the window', () => {
  it('is as big as the window allows, and the whole level is always in view', () => {
    for (let width = 320; width < 5200; width += 97) for (let height = 240; height < 3000; height += 61) {
      const { scale, x, y } = fitLevel(width, height), w = WIDTH * scale, h = HEIGHT * scale;
      expect(Math.min(width - w, height - h)).toBeCloseTo(0);
      expect(x).toBeGreaterThanOrEqual(0); expect(y).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(width + 0.5); expect(y + h).toBeLessThanOrEqual(height + 0.5);
    }
  });
  it('has no borders from 4:3 to 2:1', () => {
    for (let shape = 4 / 3; shape <= 2; shape += 0.01) {
      const width = 1600, height = Math.round(width / shape), { scale, bottom, x, y } = fitLevel(width, height);
      expect([x, y]).toEqual([0, 0]);
      expect(bottom * scale).toBeGreaterThanOrEqual(height - 1e-6);
      expect(bottom * scale).toBeLessThan(height + scale);
    }
  });
  it('shows no more than that below the level', () => {
    const { bottom, y } = fitLevel(800, 2400);
    expect(bottom).toBe(HEIGHT + DEEPEST);
    expect(y).toBeGreaterThan(0);
  });
  it('stays a size where there is no room at all', () => {
    expect(fitLevel(0, 0).scale).toBeGreaterThan(0);
  });
});
