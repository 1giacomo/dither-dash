import { describe, expect, it } from 'vitest';
import { Rng } from '../../core/rng';
import { OFTEN, Schedule, type Plan } from './often';

const CAST = [{ id: 'bug', rarity: 'common' }, { id: 'java', rarity: 'odd' }, { id: 'bare', rarity: 'rare' }] as const;
/** Plays `rounds` rounds on maps that stay for `stay` each. `luck`: does whoever comes join? Returns the rounds in which somebody came. */
function play(rounds: number, luck: boolean, seed = 1, stay = 7): number[] {
  const rng = new Rng(seed), s = new Schedule({}, undefined, () => rng.next()), came: number[] = [];
  for (let round = 1; round <= rounds; round++) {
    if (!s.comes((round - 1) % stay + 1)) { s.round(); continue; }
    came.push(round);
    s.over(s.who(CAST)!, luck);
  }
  return came;
}
const seeds = Array.from({ length: 40 }, (_, i) => i);

describe('how often somebody comes', () => {
  it('the first one on the first map, or soon after it', () => {
    for (const seed of seeds) {
      expect(play(9, true, seed, 10).length, 'a map that stays').toBeGreaterThanOrEqual(1);
      expect(play(14, true, seed, 4).length, 'maps that go by quickly').toBeGreaterThanOrEqual(1);
    }
  });
  it('then as often as when they still came in any round: one in 8, however long the maps stay', () => {
    for (const stay of [3, 4, 6, 8, 10]) {
      const each = 2000 / play(2000, true, stay, stay).length;
      expect(each, `maps of ${stay} rounds`).toBeGreaterThan(7);
      expect(each, `maps of ${stay} rounds`).toBeLessThan(9.5);
    }
  });
  it('sooner after a miss, but not right after it', () => {
    const missed = play(2000, false);
    expect(missed.length).toBeGreaterThan(play(2000, true).length * 1.3);
    for (const [i, round] of missed.entries()) if (i) expect(round - missed[i - 1]!).toBeGreaterThan(OFTEN.pause);
  });
  it('rather when a map has become interesting than at its beginning', () => {
    for (const stay of [6, 8, 10]) {
      const at = new Array<number>(stay).fill(0);
      for (const seed of seeds) for (const round of play(500, true, seed, stay)) at[(round - 1) % stay]!++;
      const all = at.reduce((a, b) => a + b), first = at[0]! + at[1]!, late = at.slice(3).reduce((a, b) => a + b);
      expect(first / all, `first two of ${stay}`).toBeLessThan(0.08);
      expect(late / all, `from the fourth of ${stay}`).toBeGreaterThan(0.65);
      expect(at[0]! < at[1]! && at[1]! < at[2]! && at[2]! < at[3]!).toBe(true);
    }
  });
  it('even for somebody who never gets past the first round of a map', () => {
    for (const seed of seeds) {
      const came = play(200, true, seed, 1);
      for (const [i, round] of came.entries()) expect(round - (came[i - 1] ?? 0)).toBeLessThanOrEqual(OFTEN.then[1]! + OFTEN.patience + 1);
    }
  });
  it('common ones come more often than rare ones, and whoever was missed often comes back', () => {
    const rng = new Rng(9), s = new Schedule({}, undefined, () => rng.next()), count: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) { const who = s.who(CAST)!; count[who] = (count[who] ?? 0) + 1; }
    expect(count.bug).toBeGreaterThan(count.java! * 1.5);
    expect(count.java).toBeGreaterThan(count.bare! * 1.5);
    s.over('bare', false);
    let back = 0;
    for (let i = 0; i < 1000; i++) if (s.who(CAST) === 'bare') back++;
    expect(back).toBeGreaterThan(450);
    expect(s.who([])).toBeUndefined();
  });
  it('goes on where it was after a reload, and survives nonsense in the storage', () => {
    let kept: Plan = {};
    // as it was remembered when there were more ways than one
    const s = new Schedule({ wait: 1, way: 'package', missed: 'bug', told: { carry: 2, package: 1 } } as Plan, p => { kept = p; });
    s.round();
    expect(kept).toMatchObject({ wait: 0, late: 0, missed: 'bug', told: { carry: 2 } });
    expect(s.explains(2)).toBe(false);
    s.round();
    expect(kept).toMatchObject({ wait: 0, late: 1 });
    expect(new Schedule(kept).due).toBe(true);
    for (const wait of [-4, NaN, 'x', null]) expect(new Schedule({ wait, late: wait } as Plan).due).toBe(false);
  });
  it('explains itself a limited number of times', () => {
    const s = new Schedule({});
    expect([1, 2, 3].map(() => { const explains = s.explains(2); s.told(); return explains; })).toEqual([true, true, false]);
  });
});
