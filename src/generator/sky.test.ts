import { describe, expect, it, vi } from 'vitest';
import type { InputFrame, Level, Piece, Vec } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { isOpen } from './block';
import { Habits } from './habits';
import { evolve, generate, solve } from './index';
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
  // levels that can be flown over from start to goal
  const level = (map: string, seed: number, difficulty: number): Level => generate({ map: mapById(map), seed, difficulty });
  const high = (r: Round) => !!r.way && isOver(over(r.level, r.way.path));
  const rounds = play(level('last-fragments', 419, 0.4), flyer, 7, 419), from = rounds.findIndex(r => closed(r.level));

  it('finds the sky closed after a few rounds, but not at once', () => {
    expect(from).toBeGreaterThanOrEqual(3);
    expect(rounds.slice(0, from).filter(high).length).toBeGreaterThanOrEqual(3);
    expect(rounds[from - 1]!.why).toBe('over');
    expect(high(rounds[from]!)).toBe(false);
  });
  it('sees it open again after some rounds', () => {
    expect(rounds.slice(from).filter(r => closed(r.level)).length).toBeLessThanOrEqual(SKY_STAYS);
    expect(closed(rounds[from + SKY_STAYS]!.level)).toBe(false);
  });
  it('always gets a level that is in order and can be beaten', () => {
    for (const r of rounds) {
      expect(faults(r.level)).toEqual([]);
      const s = solve(r.level);
      expect(s).toMatchObject({ solved: true });
      expect(replay(r.level, s.inputs)).toBeTruthy();
    }
  });

  it.each([['first-snow', 428, 0.4], ['night-shift', 415, 0.25], ['happy-trees', 542, 0.25]] as const)('has to go below when it is closed, and there is a way: %s', (map, seed, difficulty) => {
    const before = level(map, seed, difficulty), inputs = flyer(before)!, way = wayOf(before, inputs);
    const after = evolve(before, 'harder', seed, { close: way, went: way, sky: true });
    expect(closed(after)).toBe(true);
    expect(faults(after)).toEqual([]);
    expect(isOpen(withoutPowers(after), way)).toBe(false);
    expect(solve({ ...withoutPowers(after), proof: undefined }, { where: overhead(after), maxStates: 900 }).solved).toBe(false);
    expect(solve({ ...withoutPowers(after), proof: undefined })).toMatchObject({ solved: true });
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
