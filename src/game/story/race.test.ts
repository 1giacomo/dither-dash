import { describe, expect, it } from 'vitest';
import type { InputFrame, Level } from '../../core/types';
import { generate, pack, solve } from '../../generator';
import { unpack } from '../../generator/tape';
import { MAPS } from '../../maps';
import { createWorld, stepWorld } from '../../sim/world';
import { Ghost } from './ghost';
import { clock, gap, seconds } from './times';
import { Progress, type StorySaved } from './progress';
import { Race } from './race';
import { LocalRecords } from './records';
import { markOf, ticksOf, type Run, type Stage } from './stage';

/** One whose best run also wins for somebody who waits a moment first. */
const level: Level = generate({ map: MAPS[0]!, seed: 7, difficulty: 0.2 });
const inputs = solve(level).inputs, keys = pack(inputs), ticks = inputs.length;
const stage: Stage = { id: 'test', name: 'Test', level: { ...level, proof: keys } };
const run: Run = { ticks, keys };
const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** Somebody who waits before every run. */
const late = (wait: number): Run => { const all = [...Array.from({ length: wait }, () => IDLE), ...inputs]; return { ticks: all.length, keys: pack(all) }; };

/** Plays these keys the way the game does. */
function play(race: Race, by: readonly InputFrame[], fair = true) {
  const w = createWorld(stage.level);
  race.watch(w, fair);
  for (const input of by) { stepWorld(w, input); race.watch(w, fair); }
  return w;
}

describe('times', () => {
  it('are never shown better than they were, and tell any two runs apart', () => {
    expect([60, 61, 187, 0].map(clock)).toEqual(['1.00', '1.02', '3.12', '0.00']);
    for (let t = 1; t < 2000; t++) { expect(+clock(t)).toBeGreaterThanOrEqual(t / 60); expect(clock(t)).not.toBe(clock(t + 1)); }
    expect(seconds(187)).toBe('3.12 s');
  });
  it('write times in plain numbers', () => {
    expect(seconds(384)).toBe('6.40 s');
    expect([gap(-15), gap(24), gap(0)]).toEqual(['-0.25', '+0.40', '+0.00']);
  });
});

describe('the ghost', () => {
  it('goes exactly where the run went, whatever order it is asked in', () => {
    const ghost = Ghost.of(level, run)!, w = createWorld(level), way = [{ ...w.player }];
    for (const input of inputs) { stepWorld(w, input); way.push({ ...w.player }); }
    for (const t of [0, 1, 30, 31, ticks - 1, 10, 50]) expect(ghost.at(t)).toEqual(way[t]);
    expect(ghost.at(ticks)).toBe(null);
  });
  it('stays at home when its keys no longer win in that time', () => {
    expect(Ghost.of(level, { ticks: ticks - 1, keys })).toBe(null);
    expect(Ghost.of(level, { ticks, keys: [0, ticks] })).toBe(null);
    expect(Ghost.of(level, { ticks })).toBe(null);
    expect(Ghost.of(level, null)).toBe(null);
  });
});

describe('a race', () => {
  it('says halfway how far ahead or behind you are', () => {
    const behind = new Race(stage, run);
    play(behind, unpack(late(20).keys!));
    expect(behind.split!.behind).toBeGreaterThanOrEqual(19);
    expect(behind.split!.behind).toBeLessThanOrEqual(21);
    const ahead = new Race(stage, late(20));
    play(ahead, inputs);
    expect(ahead.split!.behind).toBeLessThanOrEqual(-19);
    expect(ahead.split!.tick).toBeLessThan(ticks * 0.9);
  });
  it('starts again with every new world', () => {
    const race = new Race(stage, run);
    play(race, inputs);
    race.won(run, true);
    race.watch(createWorld(level), true);
    expect([race.split, race.result]).toEqual([null, null]);
  });
  it('keeps the best run, and lets it run along from the next try on', () => {
    const race = new Race(stage, null);
    expect(race.ghost).toBe(null);
    play(race, unpack(late(30).keys!));
    expect(race.won(late(30), true)).toMatchObject({ better: true, before: null, counts: true });
    expect(race.ghost).toBe(null);
    race.again();
    expect(race.ghost!.ticks).toBe(ticks + 30);
    play(race, inputs);
    expect(race.won(run, true)).toMatchObject({ better: true, before: { ticks: ticks + 30 } });
    race.again();
    play(race, unpack(late(5).keys!));
    expect(race.won(late(5), true)).toMatchObject({ better: false, before: run });
    race.again();
    expect(race.ghost!.ticks).toBe(ticks);
  });
  it('does not count when anything made it easier, even for a moment', () => {
    const race = new Race(stage, null), w = createWorld(level);
    race.watch(w, true);
    inputs.forEach((input, i) => { stepWorld(w, input); race.watch(w, i !== 10); });
    expect(race.won(run, true)).toEqual({ ticks, before: null, better: false, counts: false });
    expect(race.mine).toBe(null);
  });
});

describe('best times', () => {
  it('say honestly whose they are', () => {
    let mine: Run | null = null;
    const records = new LocalRecords(() => mine);
    expect(records.best(stage)).toEqual({ who: 'Dither', ticks });
    mine = { ticks };
    expect(records.best(stage).who).toBe('Dither');
    mine = { ticks: ticks - 1 };
    expect(records.best(stage)).toEqual({ who: 'You', ticks: ticks - 1 });
  });
});

describe('what is remembered', () => {
  it('survives a reload, but not a change of the level', () => {
    let disk: StorySaved | undefined;
    const progress = new Progress(undefined, story => { disk = JSON.parse(JSON.stringify(story)); });
    progress.keep(stage, run);
    progress.ghost = false;
    const later = new Progress(disk, () => {});
    expect(later.run(stage)).toMatchObject(run);
    expect(later.ghost).toBe(false);
    const other = { ...stage, level: { ...level, pieces: level.pieces.slice(1) } };
    expect(markOf(other.level)).not.toBe(markOf(level));
    expect(later.run(other)).toBe(null);
  });
  it('works without storage', () => {
    const progress = new Progress(undefined, () => {});
    expect(progress.run(stage)).toBe(null);
    progress.keep(stage, run);
    expect(progress.run(stage)).toMatchObject({ ticks });
  });
  it('lets old days keep their time, not their ghost', () => {
    const progress = new Progress(undefined, () => {}), day = (id: string): Stage => ({ ...stage, id });
    progress.keep(day('day-1'), run); progress.keep(day('day-2'), run); progress.keep(stage, run);
    progress.forgetKeys('day-2', 'day-');
    expect([progress.run(day('day-1')), progress.run(day('day-2')), progress.run(stage)].map(r => !!r!.keys)).toEqual([false, true, true]);
  });
  it('knows how long a run was without playing it', () => expect(ticksOf(keys)).toBe(ticks));
});
