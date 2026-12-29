import { expect, describe, it, vi } from 'vitest';
import type { InputFrame, Level } from '../core/types';
import { makePiece } from '../pieces';
import type { Way } from './block';
import { Habits } from './habits';
import { track } from './solve';
import { pack } from './tape';
import { lengthOf, unlike } from './ways';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

const right = (ticks: number, jump = 0): InputFrame[] =>
  Array.from({ length: ticks }, (_, i) => ({ left: false, right: true, up: false, down: false, run: true, jump: i < jump }));
/** A long floor with a trampoline on it: the engine wants the player to bounce, but one can also hop over it. */
const plan = [...right(20), ...right(110, 3)], hop = [...right(20), ...right(110, 20)];
const level: Level = {
  mapId: 'fake-up', seed: 1, difficulty: 0.3, start: { col: 4, row: 15 }, goal: { col: 23, row: 3 },
  pieces: [{ ...makePiece('gadget.trampoline', 1, 10, 15), params: { power: 11 } }], proof: pack(plan),
};
const planned: Way = { path: track(level, plan) }, around: Way = { path: track(level, hop) };

describe('habits', () => {
  it('(the two ways of this test are really different)', () => {
    expect(unlike(planned.path, around.path)).toBeGreaterThan(0.3);
    expect(lengthOf(around.path)).toBeLessThan(0.8 * lengthOf(planned.path));
  });
  it('begin with the second time', () => {
    const h = new Habits();
    expect(h.won(planned, level)).toBeNull();
    expect(h.won(planned, level)).toBe('again');
  });
  it('are forgotten with the scenario', () => {
    const h = new Habits();
    h.won(planned, level);
    h.forget();
    expect(h.won(planned, level)).toBeNull();
  });
  it('a shortcut is noticed at once', () => {
    expect(new Habits().won(around, level)).toBe('shortcut');
  });
  it('a longer way is not a shortcut', () => {
    expect(new Habits().won(planned, { ...level, proof: pack(hop) })).toBeNull();
  });
  it('levels that do not say what they had in mind have no shortcuts', () => {
    const h = new Habits(), { proof: _, ...bare } = level;
    expect(h.won(around, bare)).toBeNull();
    expect(h.won(around, bare)).toBe('again');
  });
});
