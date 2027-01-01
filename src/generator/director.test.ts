import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { Director } from './index';

/** A player who beats levels up to their skill and dies more the further beyond it they go. */
function play(skill: number, rounds: number, seed = 1): { path: number[]; deaths: number[] } {
  const d = new Director(), rng = new Rng(seed), path: number[] = [], deaths: number[] = [];
  for (let i = 0; i < rounds; i++) {
    let lost = 0;
    while (rng.next() > Math.min(0.97, Math.max(0.03, 0.55 + (skill - d.difficulty) * 2.5)) && lost < 60) { d.died({ x: 0, y: 0 }); lost++; }
    d.won(8, 6);
    path.push(d.difficulty);
    deaths.push(lost);
  }
  return { path, deaths };
}

describe('director', () => {
  it('goes up faster after clean wins than after hard ones', () => {
    const clean = new Director(0.3), hard = new Director(0.3);
    for (let i = 0; i < 3; i++) hard.died();
    expect(clean.won(5).difficulty - 0.3).toBeGreaterThan(2 * (hard.won(30).difficulty - 0.3));
    expect(hard.difficulty).toBeGreaterThan(0.3);
  });
  it('does not ask for more when a level was a long struggle', () => {
    const d = new Director(0.5);
    for (let i = 0; i < 9; i++) d.died();
    const now = d.difficulty;
    expect(now).toBeLessThan(0.5);
    expect(d.won(100).difficulty).toBe(now);
  });
  it('is patient first, then helps, and keeps helping', () => {
    const d = new Director(0.5);
    const next = Array.from({ length: 10 }, () => d.died().next);
    expect(next).toEqual(['keep', 'keep', 'keep', 'easier', 'keep', 'keep', 'easier', 'keep', 'keep', 'easier']);
  });
  it('remembers where the player died until things change', () => {
    const d = new Director();
    d.died({ x: 1, y: 2 });
    d.died({ x: 3, y: 4 });
    expect(d.deaths).toEqual([{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    d.changed();
    expect(d.deaths).toEqual([]);
    d.died({ x: 1, y: 2 });
    d.won(3);
    expect(d.deaths).toEqual([]);
  });
  /** Rounds until it asks for another scenario, when each takes this long. */
  const stays = (d: Director, seconds: number, falls = 0): number => {
    for (let round = 1; ; round++) {
      for (let i = 0; i < falls; i++) d.died();
      if (d.won(seconds).fresh) return round;
    }
  };
  it('stays with a quick level for 6 to 10 rounds, and leaves a long one sooner', () => {
    const d = new Director();
    expect([5, 12, 15].map(s => stays(d, s))).toEqual([10, 10, 10]);
    expect([20, 25].map(s => stays(d, s))).toEqual([8, 6]);
    expect([40, 60].map(s => stays(d, s))).toEqual([4, 3]);
  });
  it('goes on after a single round that was a fight', () => {
    expect(stays(new Director(), 80)).toBe(1);
    expect(stays(new Director(), 50, 11)).toBe(1);
    const d = new Director();
    for (let i = 0; i < 4; i++) expect(d.won(8).fresh).toBe(false);
    expect(d.won(90).fresh).toBe(true);
    expect(stays(d, 8), 'and the next one starts from nothing').toBe(10);
  });
  describe('knowing how many rounds are left', () => {
    /** What it expected before each round, until another scenario came. */
    const expected = (d: Director, seconds: (round: number) => number, par: number): number[] => {
      const left: number[] = [];
      for (let round = 1; ; round++) { d.expects(par); left.push(d.left); if (d.won(seconds(round)).fresh) return left; }
    };
    it('it is right all the way when the player is as quick as usual', () => {
      const d = new Director();
      for (let i = 0; i < 4; i++) expected(d, () => 20, 8); // it gets to know them
      expect(expected(d, () => 20, 8)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
      expect(expected(d, () => 10, 4)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
    });
    it('a long level is known to leave soon, already when it comes', () => {
      const d = new Director();
      d.expects(30);
      expect(d.left).toBe(1);
      d.expects(20);
      expect(d.left).toBe(3);
    });
    it('it is corrected while the player is slower or quicker than that', () => {
      const slow = expected(new Director(), () => 32, 6), quick = expected(new Director(), () => 9, 8);
      expect([slow.length, slow.at(-1)]).toEqual([5, 1]);
      expect([quick.length, quick.at(-1)]).toEqual([10, 1]);
      slow.concat(quick).forEach(n => expect(n).toBeGreaterThan(0));
    });
    it('a promise is kept, however long it takes, and whatever happens', () => {
      const d = new Director();
      for (let i = 0; i < 8; i++) d.won(17); // one more like that, and it would be time
      d.hold(4);
      const seen = Array.from({ length: 4 }, () => { const { left } = d; for (let i = 0; i < 12; i++) d.died(); return [left, d.won(90).fresh]; });
      expect(seen).toEqual([[4, false], [3, false], [2, false], [1, true]]);
      expect(stays(d, 20), 'and the next one is like any other').toBe(8);
    });
    it('a promise makes nothing longer either, and can be taken back', () => {
      const d = new Director();
      d.hold(4);
      expect(stays(d, 5)).toBe(4);
      d.hold(4); d.won(60); d.won(60); d.release();
      expect(d.won(60).fresh).toBe(true);
      d.hold(4); d.restart();
      expect(stays(d, 20)).toBe(8);
    });
  });
  it('counts from zero when the player asked for another one', () => {
    const d = new Director();
    for (let i = 0; i < 5; i++) d.won(20);
    d.restart();
    expect(stays(d, 20)).toBe(8);
  });
  it('never leaps, and stays between 0 and 1', () => {
    for (const skill of [-1, 0.5, 3]) {
      const { path } = play(skill, 60);
      path.forEach(v => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); });
    }
    const d = new Director(0.5);
    let before = 0.5;
    for (let i = 0; i < 200; i++) {
      const { difficulty } = i % 7 ? d.died() : d.won(2);
      expect(Math.abs(difficulty - before)).toBeLessThanOrEqual(0.12);
      before = difficulty;
    }
  });
  it('settles where the player dies a few times per win', () => {
    for (const skill of [0.3, 0.5, 0.7]) {
      const { path, deaths } = play(skill, 120, 7), late = path.slice(40), lost = deaths.slice(40);
      const mean = late.reduce((a, b) => a + b) / late.length, each = lost.reduce((a, b) => a + b) / lost.length;
      expect(Math.abs(mean - skill)).toBeLessThan(0.3);
      expect(each).toBeGreaterThan(0.5);
      expect(each).toBeLessThan(7);
    }
  });
});
