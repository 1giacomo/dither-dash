import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GenerateOptions, Level } from '../core/types';

/** What is being built: `later` in the worker for things that can wait, `now` because somebody waits. */
let later: Job[] = [], now: Job[] = [];
interface Job { map: string; difficulty: number; done(): Promise<void>; fail(): Promise<void> }
const build = (list: () => Job[]) => ({ map, seed, difficulty }: GenerateOptions) => new Promise<Level>((resolve, reject) => {
  const level: Level = { mapId: map.id, seed, difficulty, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces: [] };
  const soon = async () => { for (let i = 0; i < 5; i++) await null; };
  list().push({ map: map.id, difficulty, done: () => { resolve(level); return soon(); }, fail: () => { reject(new Error('no')); return soon(); } });
});
vi.mock('../generator', async original => ({ ...await original<object>(), generateAhead: vi.fn(build(() => later)), generateAsync: vi.fn(build(() => now)) }));
const { Ahead } = await import('./ahead');
const { MAPS } = await import('../maps');

const HOME = 'pyramids';
/** Everything that is asked for gets built. */
const rest = async (from = 0) => { for (let i = from; i < later.length; i++) await later[i]!.done(); };
beforeEach(() => { later = []; now = []; });

describe('levels that lie ready', () => {
  it('are two for this map and two other maps, built one after the other, one of each kind first', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.4);
    expect(later).toHaveLength(1);
    await rest();
    expect(later.map(j => j.map === HOME)).toEqual([true, false, true, false]);
    expect(later[1]!.map).not.toBe(later[3]!.map);
  });
  it('are there at once, twice in a row, and the third one is built at once', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.4); await rest();
    for (const wish of ['pieces', 'map'] as const) {
      const got = [await ahead.take(wish, HOME, 0.4), await ahead.take(wish, HOME, 0.4)];
      expect(got.map(l => l.mapId === HOME)).toEqual(wish === 'pieces' ? [true, true] : [false, false]);
    }
    expect(now).toEqual([]);
    void ahead.take('pieces', HOME, 0.4); void ahead.take('map', HOME, 0.4);
    expect(now.map(j => [j.map === HOME, j.difficulty])).toEqual([[true, 0.4], [false, 0.4]]);
  });
  it('are not built twice: one that is on its way already is the one', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.4);
    const coming = ahead.take('pieces', HOME, 0.4);
    await later[0]!.done();
    expect([(await coming).mapId, now.length]).toEqual([HOME, 0]);
  });
  it('are built anew when the player got better, and the old ones do until then', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.4); await rest();
    ahead.fill(HOME, 0.45);
    expect(later).toHaveLength(4);
    ahead.fill(HOME, 0.6);
    expect(later).toHaveLength(5);
    expect((await ahead.take('pieces', HOME, 0.6)).difficulty).toBe(0.5);
    await rest(4);
    expect(later.slice(4).every(j => j.difficulty === 0.7)).toBe(true);
    expect((await ahead.take('map', HOME, 0.6)).difficulty).toBe(0.7);
    expect(now).toEqual([]);
  });
  it('of another run do not come when they are far too hard', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.8); await rest();
    void ahead.take('pieces', HOME, 0.2);
    expect(now.map(j => j.difficulty)).toEqual([0.2]);
  });
  it('never lead back to the map one has just left, whatever the dice say', async () => {
    const dice = vi.spyOn(Math, 'random');
    for (let i = 0; i < MAPS.length; i++) {
      later = []; dice.mockReturnValue(0.5);
      const ahead = new Ahead();
      ahead.fill(HOME, 0.4); await rest();
      const next = (await ahead.take('map', HOME, 0.4)).mapId;
      dice.mockReturnValue(i / MAPS.length);
      ahead.fill(next, 0.4); await rest(4);
      const left = [await ahead.take('map', next, 0.4), await ahead.take('map', next, 0.4)].map(l => l.mapId);
      expect(left).not.toContain(HOME);
      expect(left).not.toContain(next);
      expect((await ahead.take('pieces', next, 0.4)).mapId).toBe(next);
    }
    dice.mockRestore();
  });
  it('are built when they are needed, where preparing them failed', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.4);
    const wanted = ahead.take('pieces', HOME, 0.4);
    await later[0]!.fail();
    expect(now).toHaveLength(1);
    await now[0]!.done();
    expect((await wanted).mapId).toBe(HOME);
    // and it does not try again and again by itself
    expect(later).toHaveLength(1);
    ahead.fill(HOME, 0.4);
    expect(later).toHaveLength(2);
  });
  it('are not built when nobody plays any more', async () => {
    const ahead = new Ahead();
    ahead.fill(HOME, 0.4);
    ahead.clear();
    await rest();
    expect(later).toHaveLength(1);
  });
});
