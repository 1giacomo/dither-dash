import { describe, expect, it } from 'vitest';
import { replay } from '../../generator';
import { unpack } from '../../generator/tape';
import { MAPS } from '../../maps';
import { buildDay, dayOf } from './daily';
import { polish } from './make/polish';

const days = (n: number) => Array.from({ length: n }, (_, i) => dayOf(new Date(2026, 11, 28 + i)));

describe('the level of the day', () => {
  it('is the same from the first to the last minute of a day', () => {
    expect(dayOf(new Date(2026, 11, 29, 0, 1))).toEqual(dayOf(new Date(2026, 11, 29, 23, 59)));
    expect(dayOf(new Date(2026, 11, 29)).id).toBe('day-2026-12-29');
  });
  it('gets harder from Monday to Sunday', () => {
    const week = days(7).map(d => d.difficulty);
    expect([...week].sort((a, b) => a - b)).toEqual(week);
    expect(dayOf(new Date(2027, 0, 4)).difficulty).toBe(week[0]);
  });
  it('goes through all worlds before one comes again', () => {
    const maps = days(MAPS.length * 2).map(d => d.mapId);
    expect(new Set(maps.slice(0, MAPS.length)).size).toBe(MAPS.length);
    maps.forEach((m, i) => i && expect(m).not.toBe(maps[i - 1]));
  });
  it('can be beaten, with the best run it comes with', { timeout: 120_000 }, () => {
    const day = days(1)[0]!, stage = buildDay(day, 60), inputs = unpack(stage.level.proof!);
    expect(replay(stage.level, inputs)?.length).toBe(inputs.length + 1);
    // the engine builds the same level every time, see v2.test.ts, and so does the search for a faster run
    const { level } = stage;
    expect(polish(level, inputs, 60)).toEqual(polish(level, inputs, 60));
  });
});
