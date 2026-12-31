import { describe, expect, it } from 'vitest';
import type { InputFrame, Level, World } from '../core/types';
import { Director } from '../generator';
import { MAPS } from '../maps';
import { makePiece } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import { Loot, place, WINS } from './loot';
import { READY } from './ready';
import { PIECES_TO_WIN, Stock } from './stock';

const keys = (over: Partial<InputFrame> = {}): InputFrame => ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });
const free = READY.levels.find(l => place(l))!, FAN = 'gadget.fan';
/** Nothing above this start that anybody could reach. */
const shut = (level: Level): Level => ({ ...level, pieces: [...level.pieces, makePiece('block.single', 999, level.start.col, level.start.row - 2)] });
/** A piece that waits above the start of `free`. */
const offered = (from = { missing: () => [FAN] as readonly string[] }) => { const l = new Loot(from, () => 0); expect(l.arrive(free, true, WINS)).toBe(true); expect(l.state).toBe('offered'); return l; };
const take = (l: Loot, w: World = createWorld(free)): World => { w.player.x = l.spot.x - 5; w.player.y = l.spot.y - 5; expect(l.follow(w)).toBe(true); return w; };
const taken = () => { const l = offered(); return { l, w: take(l) }; };

describe('a piece to win', () => {
  it('can be reached with one jump on the spot, in every level that has room for it', () => {
    const levels = READY.levels.filter(l => place(l));
    expect(levels.length).toBeGreaterThan(MAPS.length / 2);
    for (const level of levels) {
      const l = new Loot(undefined, () => 0), w = createWorld(level);
      l.arrive(level, true, WINS);
      let got = false;
      for (let i = 0; i < 90 && !got; i++) {
        stepWorld(w, keys({ jump: i > 10 && i < 60 }));
        got = l.follow(w);
        if (i <= 10) expect(got, 'nobody takes it by just standing there').toBe(false);
      }
      expect(got, level.mapId).toBe(true);
    }
  });
  it('comes when four rounds are left, not sooner', () => {
    const l = new Loot(undefined, () => 0);
    expect([7, 6, 5, 4].map((left, i) => l.arrive(free, i === 0, left))).toEqual([false, false, false, true]);
  });
  it('comes one round later when there was no room, or when the player was slower than usual, and not at all after that', () => {
    const l = new Loot(undefined, () => 0);
    expect([l.arrive(shut(free), true, 4), l.arrive(free, false, 3)]).toEqual([false, true]);
    const slow = new Loot(undefined, () => 0);
    expect([slow.arrive(free, true, 5), slow.arrive(free, false, 3)]).toEqual([false, true]);
    const late = new Loot(undefined, () => 0);
    expect([late.arrive(free, true, 5), late.arrive(free, false, 2), late.arrive(free, false, 1)]).toEqual([false, false, false]);
  });
  it('does not come on a map that leaves sooner than that', () => {
    const l = new Loot(undefined, () => 0);
    expect([l.arrive(free, true, 3), l.arrive(free, false, 2), l.arrive(free, false, 1)]).toEqual([false, false, false]);
  });
  it('is yours after four rounds, and the last one is the last on that map, however slow or quick the player is', () => {
    for (const seconds of [6, 15, 20, 28, 35]) {
      const d = new Director(), stock = new Stock(), l = new Loot(stock, () => 0);
      let had = 0, round = 0;
      for (let map = 0; map < 12; map++) for (round = 1; ; round++) {
        d.expects(8);
        if (l.arrive(free, round === 1, d.left)) { d.hold(WINS); take(l); }
        const yours = l.won(), { fresh } = d.won(seconds);
        if (yours) { stock.unlock(yours); had++; expect(fresh, `${seconds} s`).toBe(true); expect(round).toBeGreaterThanOrEqual(WINS); }
        if (fresh) { expect(l.here).toBe(false); break; }
      }
      expect(had, `${seconds} s`).toBeGreaterThan(9);
      expect(stock.mine().length).toBe(2 + had);
    }
  });
  it('is left behind by whoever walks away, and does not come again on that map', () => {
    const l = offered(), w = createWorld(free);
    for (let i = 0; i < 60; i++) { stepWorld(w, keys({ right: i < 5 })); expect(l.follow(w)).toBe(false); }
    expect([l.won(), l.here, l.kept]).toEqual([null, false, null]);
    expect([l.arrive(free, false, 4), l.arrive(free, false, 3)]).toEqual([false, false]);
    expect(l.arrive(free, true, 4)).toBe(true);
  });
  it('is gone after one fall, but only for whoever has taken it', () => {
    const { l } = taken();
    l.won();
    const { x } = l.spot;
    expect([l.kept, l.lose(), l.lose(), l.kept]).toEqual([{ type: FAN, won: 1 }, true, false, null]);
    expect(l.spot.x, 'it breaks where it was').toBe(x);
    expect([l.won(), l.arrive(free, false, 4)]).toEqual([null, false]);
    const waiting = offered();
    expect([waiting.lose(), waiting.state]).toEqual([false, 'offered']);
  });
  it('moves over when somebody builds in its place, and stays right on top when there is no other one', () => {
    const l = offered(), { col, row } = free.start, at = { ...l.spot }, feet = (row + 1) * 16;
    // a block somewhere else is none of its business
    l.look({ ...free, pieces: [...free.pieces, makePiece('block.single', 999, 30, 1)] });
    expect(l.spot).toEqual(at);
    // one right there, high enough to jump below it
    const over = { ...free, pieces: [...free.pieces, makePiece('block.single', 999, col, row - 3)] };
    l.look(over);
    expect(l.state).toBe('offered');
    expect(l.spot.y).toBeGreaterThan(at.y);
    expect(feet - l.spot.y).toBeGreaterThan(20);
    const low = { ...l.spot };
    l.look(shut(free));
    expect([l.state, l.spot]).toEqual(['offered', low]);
    // and back again
    l.look(free);
    expect([l.state, place(free, l.spot)]).toEqual(['offered', { ...l.spot }]);
  });
  it('comes along although the level is another one in the middle of a try', () => {
    const { l, w } = taken(), built = createWorld(shut(free));
    l.won();
    Object.assign(built.player, w.player, { x: w.player.x + 30 });
    l.look(built.level);
    for (let i = 0; i < 40; i++) l.follow(built);
    expect(l.kept).toEqual({ type: FAN, won: 1 });
    expect(Math.abs(l.spot.x - built.player.x)).toBeLessThan(35);
  });
  it('is one of those still to be won, rather a common one, and often the one that got away', () => {
    let i = 0;
    const l = new Loot(new Stock(), () => (i++ * 0.618) % 1), count = { common: 0, odd: 0, rare: 0 };
    for (let n = 0; n < 2000; n++) {
      l.arrive(free, true, 4); take(l);
      const { type } = l.kept!;
      for (const r of ['common', 'odd', 'rare'] as const) if (PIECES_TO_WIN[r].includes(type)) count[r]++;
      l.resume(null);
    }
    expect(count.common + count.odd + count.rare).toBe(2000);
    expect(count.common / PIECES_TO_WIN.common.length).toBeGreaterThan(1.5 * count.odd / PIECES_TO_WIN.odd.length);
    expect(count.odd / PIECES_TO_WIN.odd.length).toBeGreaterThan(1.5 * count.rare / PIECES_TO_WIN.rare.length);
    let again = 0;
    for (let n = 0; n < 400; n++) {
      l.arrive(free, true, 4); take(l);
      const { type } = l.kept!;
      l.lose(); l.arrive(free, true, 4); take(l);
      if (l.kept!.type === type) again++;
      l.resume(null);
    }
    expect(again).toBeGreaterThan(150);
  });
  it('is not there any more when all of them are won', () => {
    const stock = new Stock();
    stock.everything();
    expect(new Loot(stock, () => 0).arrive(free, true, 4)).toBe(false);
  });
  it('follows a little behind, and comes along after a break', () => {
    const { l, w } = taken();
    w.player.x += 100; w.player.facing = 1;
    const from = l.spot.x;
    l.follow(w);
    expect(l.spot.x - from).toBeLessThan(40);
    for (let i = 0; i < 40; i++) l.follow(w);
    expect(w.player.x - l.spot.x).toBeGreaterThan(10);
    expect(w.player.x - l.spot.x).toBeLessThan(25);
    const again = new Loot(new Stock());
    again.resume({ type: FAN, won: 3 });
    expect(again.kept).toEqual({ type: FAN, won: 3 });
    again.follow(w);
    expect(Math.abs(again.spot.x - w.player.x)).toBeLessThan(25);
    expect(again.won()).toBe(FAN);
    for (const type of ['hazard.saw', 'gadget.trampoline', 'gone']) { again.resume({ type, won: 3 }); expect([type, again.here]).toEqual([type, false]); }
  });
});
