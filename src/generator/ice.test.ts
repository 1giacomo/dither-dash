import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import type { InputFrame, Level } from '../core/types';
import { mapById } from '../maps';
import { evolve } from './evolve';
import { generate, iceShortcut, winningRuns } from './generate';
import { Habits } from './habits';
import { stepsOfIce } from './ice';
import { isPower, usingIt } from './powers';
import { replay, solve, track, withoutPowers } from './solve';
import { pack } from './tape';
import { faults } from './testing';

/** Levels in which the engine finds a place for a shortcut of ice. */
const SEEDS: [string, number, number][] = [['first-snow', 208, 0.5], ['sugar-rush', 209, 0.6]];

const build = ([map, seed, difficulty]: (typeof SEEDS)[number]): Level => generate({ map: mapById(map), seed, difficulty });
/** A run that picks up the freeze and wins. */
const icy = (level: Level): InputFrame[] | null => {
  const freeze = level.pieces.find(p => p.type === 'power.freeze');
  return freeze ? usingIt(level, freeze, { margin: 0, walls: true }, 3) : null;
};

describe('shortcuts of ice', () => {
  const levels = SEEDS.map(build), runs = levels.map(icy);

  it('lead over something deadly that is frozen', () => {
    levels.forEach((l, i) => {
      expect(runs[i]).toBeTruthy();
      expect(replay(l, runs[i]!)).toBeTruthy();
      expect(stepsOfIce(l, runs[i]!).size).toBeGreaterThan(0);
    });
  });
  it('are quicker than the usual way', () => {
    levels.forEach((l, i) => expect(runs[i]!.length).toBeLessThan(winningRuns(l)![0]!.length - 20));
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
    expect(SEEDS.map(build)).toEqual(levels);
  });
  it('stay while the level gets harder', () => {
    levels.forEach((l, i) => {
      const steps = stepsOfIce(l, runs[i]!);
      let next = l;
      for (let round = 0; round < 3; round++) {
        next = evolve(next, 'harder', 40 + round);
        expect(winningRuns(next)).toBeTruthy();
        expect(next.pieces.some(p => p.type === 'power.freeze')).toBe(true);
        for (const id of steps) expect(next.pieces.some(p => p.id === id)).toBe(true);
      }
    });
  });
  it('may be used once before the engine answers', () => {
    const habits = new Habits(), way = { path: track(levels[0]!, runs[0]!), keys: pack(runs[0]!) };
    expect(habits.won(way, levels[0]!)).toBeNull();
    expect(habits.won(way, levels[0]!)).toBe('again');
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
