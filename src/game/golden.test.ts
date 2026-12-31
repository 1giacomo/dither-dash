import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../core/types';
import { MAPS } from '../maps';
import { createWorld, stepWorld } from '../sim/world';
import { Golden, LEVELS, place } from './golden';
import { READY } from './ready';

const keys = (over: Partial<InputFrame> = {}): InputFrame => ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });
const free = READY.levels.find(l => place(l))!;
/** A golden pixel that waits above the start of `free`. */
const offered = () => { const g = new Golden(() => 0); g.arrive(free, 10); expect(g.state).toBe('offered'); return g; };
const taken = () => { const g = offered(), w = createWorld(free); w.player.x = g.spot.x - 5; w.player.y = g.spot.y - 5; expect(g.follow(w)).toBe(true); return { g, w }; };

describe('the golden pixel', () => {
  it('can be reached with one jump on the spot, in every level that has room for it', () => {
    const levels = READY.levels.filter(l => place(l));
    expect(levels.length).toBeGreaterThan(MAPS.length / 2);
    for (const level of levels) {
      const g = new Golden(() => 0), w = createWorld(level);
      g.arrive(level, 10);
      let got = false;
      for (let i = 0; i < 90 && !got; i++) { stepWorld(w, keys({ jump: i > 10 && i < 60 })); got = g.follow(w); }
      expect(got, level.mapId).toBe(true);
    }
  });
  it('is left behind by whoever walks away', () => {
    const g = offered(), w = createWorld(free);
    for (let i = 0; i < 60; i++) { stepWorld(w, keys({ right: i < 5 })); expect(g.follow(w)).toBe(false); }
    g.arrive(free, 11, false);
    expect([g.state, g.kept]).toEqual(['none', null]);
  });
  it('is yours after five levels', () => {
    const { g } = taken(), seen: boolean[] = [];
    for (let i = 0; i < LEVELS; i++) { seen.push(g.won()); g.arrive(free, 12 + i); }
    expect(seen).toEqual([false, false, false, false, true]);
    expect(g.kept).toBeNull();
  });
  it('is gone after one fall, but only then', () => {
    const { g } = taken();
    g.won();
    expect([g.kept, g.lose(), g.lose(), g.kept]).toEqual([1, true, false, null]);
    expect(g.won()).toBe(false);
    expect(offered().lose()).toBe(false); // nobody has taken that one
  });
  it('follows a little behind, and comes along after a break', () => {
    const { g, w } = taken();
    const from = { ...g.spot };
    w.player.x += 80;
    g.follow(w);
    expect(g.spot).toEqual(from);
    for (let i = 0; i < 20; i++) g.follow(w);
    expect(g.spot.x).toBeGreaterThan(from.x + 60);
    const again = new Golden();
    again.resume(3);
    expect([again.state, again.kept]).toEqual(['with', 3]);
    again.resume(null);
    expect(again.state).toBe('none');
  });
  it('waits for nobody in the first rounds, and seldom afterwards', () => {
    const g = new Golden(() => 0);
    g.arrive(free, 2);
    expect(g.state).toBe('none');
    let i = 0, times = 0;
    const h = new Golden(() => (i++ % 100) / 100);
    for (let n = 0; n < 100; n++) { h.arrive(free, 10); if (h.state === 'offered') times++; h.resume(null); }
    expect(times).toBeGreaterThan(5);
    expect(times).toBeLessThan(20);
  });
});
