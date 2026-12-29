import { afterEach, describe, expect, it } from 'vitest';
import { Rng } from '../../core/rng';
import { OFTEN, Schedule, WAYS, type Plan } from './often';

const CAST = [{ id: 'bug', rarity: 'common' }, { id: 'java', rarity: 'odd' }, { id: 'bare', rarity: 'rare' }] as const;
/** Plays `rounds` rounds. `luck`: does whoever comes join? Returns the rounds in which somebody came. */
function play(rounds: number, luck: (n: number) => boolean, seed = 1): number[] {
  const rng = new Rng(seed), s = new Schedule({}, undefined, () => rng.next()), came: number[] = [];
  for (let round = 1; round <= rounds; round++) {
    if (!s.due) { s.round(); continue; }
    came.push(round);
    s.over(s.way()!, s.who(CAST)!, luck(came.length));
  }
  return came;
}
const gaps = (list: number[]): number[] => list.slice(1).map((n, i) => n - list[i]!);

describe('how often somebody comes', () => {
  const ways = { ...OFTEN.ways };
  afterEach(() => { Object.assign(OFTEN.ways, ways); });

  it('the first one within ten rounds, even when the first is missed there is a second', () => {
    for (let seed = 0; seed < 40; seed++) {
      expect(play(10, () => true, seed).length).toBeGreaterThanOrEqual(1);
      expect(play(11, () => false, seed).length).toBeGreaterThanOrEqual(2);
    }
  });
  it('then every six to eight rounds, sooner after a miss', () => {
    for (let seed = 0; seed < 20; seed++) {
      for (const gap of gaps(play(200, () => true, seed))) expect(gap === 7 || gap === 8 || gap === 9, `gap ${gap}`).toBe(true);
      for (const gap of gaps(play(200, () => false, seed))) expect(gap).toBeLessThanOrEqual(6);
    }
  });
  it('a way can be switched off, and never comes twice in a row while there are others', () => {
    const rng = new Rng(4), s = new Schedule({}, undefined, () => rng.next());
    let last;
    for (let i = 0; i < 60; i++) { const way = s.way()!; expect(way).not.toBe(last); s.over(way, 'bug', true); last = way; }
    OFTEN.ways.package = 0;
    for (let i = 0; i < 60; i++) { const way = s.way()!; expect(way).not.toBe('package'); s.over(way, 'bug', true); }
    OFTEN.ways.carry = 0;
    expect(s.way()).toBe('stranger');
    OFTEN.ways.stranger = 0;
    expect(s.way()).toBeUndefined();
  });
  it('common ones come more often than rare ones, and whoever was missed often comes back', () => {
    const rng = new Rng(9), s = new Schedule({}, undefined, () => rng.next()), count: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) { const who = s.who(CAST)!; count[who] = (count[who] ?? 0) + 1; }
    expect(count.bug).toBeGreaterThan(count.java! * 1.5);
    expect(count.java).toBeGreaterThan(count.bare! * 1.5);
    s.over('package', 'bare', false);
    let back = 0;
    for (let i = 0; i < 1000; i++) if (s.who(CAST) === 'bare') back++;
    expect(back).toBeGreaterThan(450);
    expect(s.who([])).toBeUndefined();
  });
  it('goes on where it was after a reload, and survives nonsense in the storage', () => {
    let kept: Plan = {};
    const s = new Schedule({ wait: 3, way: 'carry' }, p => { kept = p; });
    s.round();
    expect(kept).toEqual({ wait: 2, way: 'carry' });
    expect(new Schedule(kept).due).toBe(false);
    for (const wait of [-4, NaN, 'x', null]) expect(new Schedule({ wait } as Plan).due).toBe(false);
  });
  it('explains each way a limited number of times', () => {
    const s = new Schedule({});
    for (const way of WAYS) expect([1, 2, 3].map(() => { const explains = s.explains(way, 2); s.told(way); return explains; })).toEqual([true, true, false]);
  });
});
