import { describe, expect, it } from 'vitest';
import type { Level } from '../core/types';
import { MAPS, mapById } from '../maps';
import { looksFor, readTwist, twistFor } from './twist';

const level = (mapId = MAPS[0]!.id) => ({ mapId, seed: 1, difficulty: 0.5, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces: [] }) as Level;
/** Each number in turn, over and over. */
const dice = (...values: number[]) => { let i = 0; return () => values[i++ % values.length]!; };

describe('a broken level', () => {
  it('has the colours of another world, and enough of them, for every map', () => {
    for (const map of MAPS) {
      const looks = looksFor(map.id);
      expect(looks.length, map.id).toBeGreaterThan(0);
      for (const id of looks) {
        expect(mapById(id).theme.id).not.toBe(map.theme.id);
        expect(mapById(id).theme.sky.length).toBeGreaterThanOrEqual(map.theme.sky.length);
      }
    }
  });
  it('is about one in thirty, and none in the first rounds', () => {
    let n = 0, broken = 0;
    for (let i = 0; i < 3000; i++) if (twistFor(level(), 10, false, () => (n++ % 997) / 997)?.kind === 'broken') broken++;
    expect(broken).toBeGreaterThan(60);
    expect(broken).toBeLessThan(150);
    expect(twistFor(level(), 2, true, dice(0))).toBeNull();
    expect(twistFor(level(), 10, false, dice(0, 0.99))).toEqual({ kind: 'broken', look: looksFor(level().mapId).at(-1) });
  });
  it('is remembered, unless it makes no sense', () => {
    const twist = twistFor(level(), 10, false, dice(0));
    expect(readTwist(JSON.parse(JSON.stringify(twist)), level())).toEqual(twist);
    for (const bad of [null, 3, 'broken', {}, { kind: 'broken' }, { kind: 'broken', look: 'atlantis' }, { kind: 'broken', look: level().mapId }]) expect(readTwist(bad, level())).toBeNull();
    expect(readTwist(twist, null)).toBeNull();
  });
});

describe('the lights', () => {
  it('go out only in a level one knows, and not in the first rounds', () => {
    expect(twistFor(level(), 10, true, dice(0))).toEqual({ kind: 'dark' });
    expect(twistFor(level(), 10, false, dice(0))?.kind).toBe('broken');
    expect(twistFor(level(), 6, true, dice(0))?.kind).toBe('broken');
    expect(twistFor(level(), 10, true, dice(0.5))).toBeNull();
  });
  it('stay out when one comes back', () => {
    expect(readTwist({ kind: 'dark' }, level())).toEqual({ kind: 'dark' });
    expect(readTwist({ kind: 'dark' }, null)).toBeNull();
  });
});
