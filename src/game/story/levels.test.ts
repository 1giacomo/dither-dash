import { describe, expect, it } from 'vitest';
import { replay } from '../../generator';
import { unpack } from '../../generator/tape';
import { faults } from '../../generator/testing';
import { JOURNEY, LEVELS, WORLDS } from './journey';
import { limitOf } from './medals';

describe('the levels of the story', () => {
  it('have ids and names of their own', () => {
    const stages = JOURNEY.flatMap(w => w.stages);
    expect(stages.length).toBeGreaterThan(0);
    expect(new Set(stages.map(s => s.id)).size).toBe(stages.length);
    expect(new Set(stages.map(s => s.name)).size).toBe(stages.length);
    expect(stages.every(s => s.name.trim())).toBe(true);
  });
  for (const { mapId, stages } of JOURNEY) describe(mapId, () => {
    it('is a world on the way, with its levels in order', () => {
      expect(WORLDS).toContain(mapId);
      expect(stages.length).toBeLessThanOrEqual(LEVELS);
      stages.forEach((s, i) => { expect(s.id).toBe(`${mapId}-${i + 1}`); expect(s.level.mapId).toBe(mapId); });
    });
    for (const { id, name, level } of stages) it(`${id}, ${name}: can still be beaten with its proof`, () => {
      // when this fails: `node tools/story.mjs check`, then `renew`, see docs/story.md
      const inputs = unpack(level.proof!), path = replay(level, inputs);
      expect(path, 'the best run no longer wins').not.toBe(null);
      expect(path!.length, 'the best run wins sooner than it says').toBe(inputs.length + 1);
      expect(faults(level)).toEqual([]);
      expect(limitOf('gold', inputs.length)).toBeGreaterThan(inputs.length);
    });
  });
});
