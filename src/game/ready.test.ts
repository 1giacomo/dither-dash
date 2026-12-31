import { describe, expect, it } from 'vitest';
import type { InputFrame, Level, MapDef } from '../core/types';
import { generate, pack, replay, solve } from '../generator';
import { interest } from '../generator/generate';
import { faults } from '../generator/testing';
import { MAPS, worldOf } from '../maps';
import { lessonLevel, LESSONS } from '../maps/lessons';
import { createWorld, stepWorld } from '../sim/world';
import { lessonLevels, READY, readyLevels, winning } from './ready';

/**
 * `npm run levels` replaces those that no longer work, before they are checked.
 * `npm run levels:new` builds all of them again.
 */
const MODE = import.meta.env.MODE, BUILD = MODE === 'levels' || MODE === 'new-levels';
/** What a new run begins with. */
const DIFFICULTY = 0.2, SEEDS = 6;
/** Seconds a run on the title may take. */
const SHORT = 3, LONG = 11;
/** Worth watching: it goes somewhere, and past something. */
const LIVELY = 7;

const works = (level: Level): boolean => !!winning(level) && !faults(level).length;

/** The first level of this map that is good to watch, or else the best of a few. */
function pick(map: MapDef): Level[] {
  let best: { level: Level; score: number } | null = null;
  for (let seed = 1; seed <= SEEDS && !(best && best.score >= LIVELY); seed++) {
    const level = generate({ map, seed, difficulty: DIFFICULTY }), inputs = winning(level);
    if (!inputs || inputs.length < SHORT * 60 || inputs.length > LONG * 60) continue;
    const score = interest(level, replay(level, inputs)!);
    if (!best || score > best.score) best = { level, score };
  }
  return best ? [best.level] : [];
}
/** The keys that show a lesson. The solver likes to hop, but where running is enough, nobody should see a jump. */
function shows(level: Level): InputFrame[] {
  const keys = Array.from({ length: LONG * 60 }, () => ({ left: false, right: true, up: false, down: false, jump: false, run: true }));
  return replay(level, keys) ? keys.slice(0, finish(level, keys)) : solve(level).inputs;
}
/** Ticks until the flag. */
function finish(level: Level, keys: readonly InputFrame[]): number {
  const world = createWorld(level);
  return keys.findIndex(k => stepWorld(world, k).some(e => e.type === 'finish')) + 1;
}
function build(): typeof READY {
  return {
    lessons: LESSONS.map(l => pack(shows(lessonLevel(l)))),
    levels: MAPS.flatMap(map => {
      const old = MODE === 'new-levels' ? undefined : READY.levels.find(l => worldOf(l.mapId) === map.id);
      return old && works(old) ? [old] : pick(map);
    }),
  };
}

const AGAIN = 'the prepared levels are out of date: run `npm run levels`';

describe('levels that are ready', () => {
  it.runIf(BUILD)('are built', async () => {
    const lines = (list: unknown[]) => list.map(v => `    ${JSON.stringify(v)}`).join(',\n');
    Object.assign(READY, build());
    await expect(`{\n  "lessons": [\n${lines(READY.lessons)}\n  ],\n  "levels": [\n${lines(READY.levels)}\n  ]\n}\n`).toMatchFileSnapshot('./ready.json');
  });
  it('have a run that beats them', () => {
    expect(READY.levels.length, AGAIN).toBeGreaterThanOrEqual(8);
    for (const level of READY.levels) {
      expect(winning(level), `${level.mapId}: ${AGAIN}`).not.toBeNull();
      expect(faults(level), `${level.mapId}: ${AGAIN}`).toEqual([]);
    }
  });
  it('have one for each lesson', () => {
    const levels = lessonLevels();
    expect(levels).toHaveLength(LESSONS.length);
    for (const level of levels) expect(winning(level), `${level.mapId}: ${AGAIN}`).not.toBeNull();
  });
  it('show running in the first lesson, without a single jump', () => {
    const keys = winning(lessonLevels()[0]!)!;
    expect(keys.some(k => k.jump), AGAIN).toBe(false);
    expect(keys.filter(k => k.run && k.right).length, AGAIN).toBeGreaterThan(keys.length * 0.9);
  });
  it('come in a new order, the wanted map first', () => {
    const wanted = READY.levels.at(-1)!.mapId;
    let n = 0;
    const list = readyLevels(wanted, () => (n = (n * 7 + 0.31) % 1));
    expect(list[0]!.mapId).toBe(wanted);
    expect(list).toHaveLength(READY.levels.length);
  });
  it('do not count when they cannot be beaten, or when something in them is gone', () => {
    const level = READY.levels[0]!;
    expect(winning({ ...level, proof: [0, 10] })).toBeNull();
    expect(winning({ ...level, proof: undefined })).toBeNull();
    expect(winning({ ...level, mapId: 'nowhere' })).toBeNull();
    expect(winning({ ...level, pieces: [{ ...level.pieces[0]!, type: 'no.such' }] })).toBeNull();
  });
});
