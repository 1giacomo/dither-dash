import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../core/constants';
import { sceneWindow } from './menu-scene';

describe('the world behind the menu', () => {
  it.each([[1280, 720, 2], [1280, 720, 1], [1920, 1080, 1], [2560, 1440, 1.5], [375, 812, 3], [812, 375, 3], [320, 480, 1], [5120, 1440, 1]])('fills a window of %i × %i at %f', (width, height, dpr) => {
    const { scale, x, y, w, h } = sceneWindow(width, height, dpr);
    expect(scale * dpr).toBeCloseTo(Math.round(scale * dpr), 6);
    expect(w * scale).toBeGreaterThanOrEqual(width);
    expect(h * scale).toBeGreaterThanOrEqual(height);
    // inside the level, so there is no edge to be seen
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
    expect(x + w).toBeLessThanOrEqual(WIDTH);
    expect(y + h).toBeLessThanOrEqual(HEIGHT);
  });
});
