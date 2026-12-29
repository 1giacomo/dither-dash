import { describe, expect, it, vi } from 'vitest';
import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps, pieceRect } from '../core/geometry';
import { mapById } from '../maps';
import { canFetch, findPlace, generate } from './index';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

describe('places for a bonus', { timeout: 60_000 }, () => {
  const levels = ['first-light', 'metro', 'happy-trees', 'metro'].map((id, i) => generate({ map: mapById(id), seed: 910 + i, difficulty: i / 4 }));

  it('nearly every level has one, also for something that takes a while to come down', () => {
    const found = { now: 0, later: 0 };
    for (const [i, level] of levels.entries()) for (const after of [0, 200]) {
      const before = JSON.stringify(level), at = findPlace(level, { seed: 5 + i, after, open: after > 0 });
      expect(JSON.stringify(level), 'the level stays as it is').toBe(before);
      if (!at) continue;
      found[after ? 'later' : 'now']++;
      expect(canFetch(level, at, after)).toBe(true);
      const box = { x: at.x, y: at.y, w: PLAYER_W, h: PLAYER_H };
      expect(level.pieces.some(p => overlaps(pieceRect(p), box))).toBe(false);
      for (const t of [level.start, level.goal]) expect(Math.hypot(at.x / TILE - t.col, (at.y + PLAYER_H) / TILE - t.row - 1)).toBeGreaterThan(3);
    }
    // the first one is a gap with nothing but a moving sun above it: no ground to lie on
    expect(found.now).toBe(levels.length - 1);
    // where a train comes by only now and then, waiting for something to land may be too much
    expect(found.later).toBeGreaterThan(0);
  });
  it('the same seed gives the same place, and one that is still good is kept', () => {
    const level = levels[0]!, at = findPlace(level, { seed: 3 })!;
    expect(findPlace(level, { seed: 3 })).toEqual(at);
    expect(findPlace(level, { seed: 99, keep: at })).toEqual(at);
  });
  it('says no where nobody can get to', () => {
    expect(canFetch(levels[0]!, { x: 3, y: -200 })).toBe(false);
  });
});
