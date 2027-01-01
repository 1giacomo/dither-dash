import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { mapById } from '../maps';
import { evolve } from './evolve';
import { generate, iceShortcut, winningRuns } from './generate';
import { Habits } from './habits';
import { stepsOfIce } from './ice';
import { isPower } from './powers';
import { replay, solve, track, withoutPowers } from './solve';
import { pack } from './tape';
import { faults } from './testing';

/** Finished levels in which the engine finds a place for a shortcut of ice, with these dice. */
const SEEDS: [string, number, number][] = [['neon-roofs', 3404, 1], ['neon-roofs', 3406, 1], ['laundry-day', 3715, 1]];

const build = ([map, seed, dice]: (typeof SEEDS)[number]) => {
  const level = withoutPowers(generate({ map: mapById(map), seed, difficulty: 0.5 })), found = iceShortcut(level, new Rng(dice), winningRuns(level)![0]!);
  return { level, step: found?.step.id, run: found?.inputs ?? [] };
};

describe('shortcuts of ice', () => {
  const all = SEEDS.map(build), levels = all.map(a => a.level);

  it('lead over something deadly that is frozen', () => {
    for (const { level, step, run } of all) {
      expect(level.pieces.some(p => p.type === 'power.freeze')).toBe(true);
      expect(replay(level, run)).toBeTruthy();
      expect(stepsOfIce(level, run)).toContain(step);
    }
  });
  it('are quicker than the usual way', () => {
    for (const { level, run } of all) expect(run.length).toBeLessThan(winningRuns(level)![0]!.length - 20);
  });
  it('come with new levels', () => {
    expect(generate({ map: mapById('neon-roofs'), seed: 3404, difficulty: 0.5 }).pieces.some(p => p.type === 'power.freeze')).toBe(true);
  });
  it('are only a bonus: the level is beaten without them, also from nothing, and past them', () => {
    for (const l of levels) {
      expect(solve({ ...withoutPowers(l), proof: undefined }).solved).toBe(true);
      for (const run of winningRuns(l)!) expect(replay(l, run)).toBeTruthy();
      expect(solve(l).needsPower).toBeUndefined();
      expect(faults(l)).toEqual([]);
    }
  });
  it('the same seed gives the same level', () => {
    expect(SEEDS.map(build)).toEqual(all);
  });
  it('stay while the level gets harder', () => {
    for (const { level, run } of all) {
      const steps = stepsOfIce(level, run);
      let next = level;
      for (let round = 0; round < 3; round++) {
        next = evolve(next, 'harder', 40 + round);
        expect(winningRuns(next)).toBeTruthy();
        expect(next.pieces.some(p => p.type === 'power.freeze')).toBe(true);
        for (const id of steps) expect(next.pieces.some(p => p.id === id)).toBe(true);
      }
    }
  });
  it('may be used once before the engine answers', () => {
    const habits = new Habits(), { level, run } = all[0]!, way = { path: track(level, run), keys: pack(run) };
    expect(habits.won(way, level)).toBeNull();
    expect(habits.won(way, level)).toBe('again');
  });
  it('nothing changes where there is no place for one', () => {
    let without = 0;
    for (let seed = 0; seed < 6; seed++) {
      const level = withoutPowers(generate({ map: mapById('pyramids'), seed: 900 + seed, difficulty: 0.5 })), before = structuredClone(level);
      if (iceShortcut(level, new Rng(seed), winningRuns(level)![0]!)) { expect(level.pieces.some(isPower)).toBe(true); continue; }
      without++;
      expect(level).toEqual(before);
    }
    expect(without).toBeGreaterThan(0);
  });
});
