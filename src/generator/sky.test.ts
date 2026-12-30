import { describe, expect, it, vi } from 'vitest';
import type { InputFrame, Level, Piece, Vec } from '../core/types';
import { makePiece } from '../pieces';
import { isOpen, type Way } from './block';
import { Habits } from './habits';
import { evolve, solve } from './index';
import { isOver, over, overhead } from './over';
import { flyer, play, wayOf, type Round } from './players';
import { SKY_STAYS } from './sky';
import { replay, withoutPowers } from './solve';
import { faults } from './testing';
import { isSky } from './theme';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

const at = (type: string, id: number, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, id, col, row), ...extra });
/** A long floor with things to fear on it, and steps high above. */
const floor = (...pieces: Piece[]): Level => ({
  mapId: 'fake-up', seed: 1, difficulty: 0.4, start: { col: 4, row: 15 }, goal: { col: 23, row: 3 }, pieces,
});
const spikes = [at('hazard.spikes', 1, 10, 15), at('hazard.spikes', 2, 15, 15)];
/** From left to right at this height. */
const line = (y: number): Vec[] => Array.from({ length: 160 }, (_, i) => ({ x: 70 + i * 2, y }));
/** Along the floor, with a full jump that is highest right over each of the spikes. */
const hops: Vec[] = line(240).map(({ x, y }) => ({ x, y: y - Math.max(0, ...[163, 243].map(at => 52 - ((x - at) / 5) ** 2)) }));
const closed = (l: Level): boolean => l.pieces.some(isSky);

describe('over the top', () => {
  it('is when most of a way has nothing above it and passes over the hazards', () => {
    expect(over(floor(...spikes), line(60))).toMatchObject({ hazards: 2, passed: 2, outside: 0 });
    expect(isOver(over(floor(...spikes), line(60)))).toBe(true);
  });
  it('is not when one jumps over them as one should', () => {
    expect(over(floor(...spikes), hops)).toMatchObject({ hazards: 2, passed: 0 });
    expect(isOver(over(floor(...spikes), hops))).toBe(false);
  });
  it('is not when there is something above', () => {
    const roof = [6, 12, 18, 24].map((col, i) => at('platform.plain', 10 + i, col, 2, { cols: 6 }));
    expect(isOver(over(floor(...spikes, ...roof), line(60)))).toBe(false);
  });
  it('is also when somebody leaves the picture for a while, whatever is there', () => {
    expect(over(floor(), line(-40)).outside).toBe(1);
    expect(isOver(over(floor(), line(-40)))).toBe(true);
  });
});

describe('the habit of flying over', () => {
  const high = { path: line(60) }, low = { path: hops }, level = floor(...spikes);
  it('is answered after a few times, even on different maps', () => {
    const h = new Habits(), seen = [];
    for (let i = 0; i < 3; i++) { seen.push(h.won(high, level)); h.forget(); }
    expect(seen).toEqual([null, null, 'over']);
  });
  it('is no habit when it happens now and then', () => {
    const h = new Habits(), seen = [];
    for (let i = 0; i < 9; i++) { seen.push(h.won(i % 3 ? low : high, level)); h.forget(); }
    expect(seen).not.toContain('over');
  });
  it('is left alone for some rounds after the sky was closed', () => {
    const h = new Habits(), shut = floor(...spikes, at('block.fence', 5, 12, 0));
    for (let i = 0; i < 3; i++) h.won(low, shut);
    const seen = Array.from({ length: 6 }, () => { h.forget(); return h.won(high, level); });
    expect(seen.indexOf('over')).toBeGreaterThanOrEqual(4);
  });
});

describe('somebody who always goes over the top', () => {
  // platforms high up from start to goal, and saws far below them
  const steps = (cols: [number, number, number][]) => cols.map(([col, row, wide], i) => at('platform.plain', i + 1, col, row, { cols: wide }));
  const levels: Level[] = [
    { mapId: 'fake-leftwards', seed: 1, difficulty: 0.45, start: { col: 28, row: 11 }, goal: { col: 3, row: 9 }, pieces: [...steps([[20, 9, 3], [14, 7, 3], [9, 8, 2]]), at('hazard.saw', 4, 17, 12), at('hazard.saw', 5, 11, 13)] },
    { mapId: 'fake-down', seed: 1, difficulty: 0.25, start: { col: 3, row: 3 }, goal: { col: 27, row: 13 }, pieces: [...steps([[13, 5, 3], [19, 7, 3]]), at('hazard.saw', 4, 14, 11), at('hazard.saw', 5, 19, 13)] },
  ];
  const high = (l: Level, way: Way | null) => !!way && isOver(over(l, way.path));

  it('has to go below once the sky is closed, and there is a way', () => {
    let shut = 0;
    for (const before of levels) {
      const way = wayOf(before, flyer(before)!);
      expect(high(before, way)).toBe(true);
      for (let seed = 1; seed <= 4; seed++) {
        const after = evolve(before, 'harder', seed, { close: way, went: way, sky: true }), free = { ...withoutPowers(after), proof: undefined };
        expect(faults(after)).toEqual([]);
        expect(solve(after)).toMatchObject({ solved: true });
        if (!closed(after)) continue;
        shut++;
        expect(isOpen(free, way)).toBe(false);
        expect(solve(free, { where: overhead(after, 2, 0), maxStates: 2500 }).solved).toBe(false);
        expect(after.pieces.filter(isSky).length).toBe(1);
      }
    }
    expect(shut).toBeGreaterThanOrEqual(6);
  });

  // twice over everything on the maps before, and once more on this one
  const habits = new Habits(), [first] = levels as [Level];
  for (let i = 0; i < 2; i++) { habits.won({ path: line(-40) }, floor(...spikes)); habits.forget(); }
  const rounds: Round[] = play(first, flyer, SKY_STAYS + 3, 1, undefined, habits), shut = rounds.map(r => closed(r.level));

  it('finds the sky closed for some rounds, and then open again', () => {
    const from = shut.indexOf(true), before = rounds[from - 1]!;
    expect(rounds[0]!.why).toBe('over');
    // at once, or after the next win when nothing fitted the first time
    expect(from).toBeLessThanOrEqual(2);
    expect(before.why).toBe('over');
    expect(shut.slice(from)).toEqual([...Array<boolean>(SKY_STAYS).fill(true), ...Array<boolean>(rounds.length - from - SKY_STAYS).fill(false)]);
    expect(isOpen(withoutPowers(rounds[from]!.level), before.way!)).toBe(false);
  });
  it('always gets a level that is in order and can be beaten', () => {
    for (const { level } of rounds) {
      expect(faults(level)).toEqual([]);
      const s = solve(level);
      expect(s).toMatchObject({ solved: true });
      expect(replay(level, s.inputs)).toBeTruthy();
    }
  });
});

describe('new trouble', () => {
  it('stands where the player really goes', () => {
    // a wide floor: the engine would go along it, the player hops from step to step above
    const steps = [6, 11, 16].map((col, i) => at('platform.plain', 3 + i, col, 13 - i * 3, { cols: 3 }));
    const level = floor(...steps, at('platform.plain', 9, 20, 5, { cols: 2 }));
    const inputs = solve(level).inputs as InputFrame[], went = wayOf(level, inputs);
    const near = (l: Level) => l.pieces.filter(p => !level.pieces.some(q => q.id === p.id && q.type === p.type))
      .some(p => went.path.some(v => Math.hypot(v.x - (p.col + p.cols / 2) * 16, v.y - (p.row + p.rows / 2) * 16) < 56));
    let close = 0;
    for (let seed = 1; seed <= 6; seed++) if (near(evolve(level, 'harder', seed, { went }))) close++;
    expect(close).toBeGreaterThanOrEqual(4);
  });
});
