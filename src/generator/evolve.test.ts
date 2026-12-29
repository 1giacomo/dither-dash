import { describe, expect, it, vi } from 'vitest';
import type { Level, Piece } from '../core/types';
import { mapById } from '../maps';
import { makePiece, pieceDef } from '../pieces';
import { evolve, generate, solve } from './index';
import { faults } from './testing';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

const at = (type: string, id: number, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, id, col, row), ...extra });
/** Two platforms over a wide gap, with spikes on both. The player starts on the right. */
const crossing = (): Level => ({
  mapId: 'fake-leftwards', seed: 1, difficulty: 0.5, start: { col: 28, row: 11 }, goal: { col: 3, row: 9 },
  pieces: [
    at('platform.plain', 1, 18, 12, { cols: 5 }), at('platform.plain', 2, 10, 11, { cols: 5 }),
    at('hazard.spikes', 3, 20, 11), at('hazard.spikes', 4, 12, 10),
  ],
});
const danger = (l: Level) => l.pieces.reduce((n, p) => n + pieceDef(p.type).danger, 0);

describe('evolve', () => {
  it('leaves the level it was given alone', () => {
    const level = crossing(), before = structuredClone(level);
    evolve(level, 'harder', 1);
    evolve(level, 'easier', 1);
    expect(level).toEqual(before);
  });
  it('harder: more danger, still the same place', () => {
    let more = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const level = crossing(), next = evolve(level, 'harder', seed);
      if (danger(next) > danger(level)) more++;
      const kept = level.pieces.filter(p => next.pieces.some(q => JSON.stringify(q) === JSON.stringify(p))).length;
      expect(kept).toBeGreaterThanOrEqual(level.pieces.length - 2);
      expect(next.pieces.length).toBeLessThanOrEqual(level.pieces.length + 2);
      expect(next.difficulty).toBeGreaterThan(level.difficulty);
      expect(faults(next)).toEqual([]);
      expect(solve(next).solved).toBe(true);
    }
    // not always: sometimes nothing nastier fits, and some additions are gadgets
    expect(more).toBeGreaterThanOrEqual(5);
  });
  it('easier: takes away what keeps killing', () => {
    const atSecond = { x: 12 * 16 + 3, y: 11 * 16 - 14 }, atFirst = { x: 20 * 16 + 3, y: 12 * 16 - 14 };
    expect(evolve(crossing(), 'easier', 1, { deaths: [atSecond, atSecond, atFirst] }).pieces.map(p => p.id)).toEqual([1, 2, 3]);
    expect(evolve(crossing(), 'easier', 1, { deaths: [atFirst, atFirst] }).pieces.map(p => p.id)).toEqual([1, 2, 4]);
  });
  it('easier: puts a helper where the player keeps falling', () => {
    const next = evolve(crossing(), 'easier', 1, { deaths: [{ x: 130, y: 300 }, { x: 122, y: 300 }, { x: 140, y: 300 }] });
    const helper = next.pieces.find(p => p.origin === 'helper')!;
    expect(helper).toBeDefined();
    expect(Math.abs((helper.col + helper.cols / 2) * 16 - 130)).toBeLessThan(64);
    // a power-up may come on top
    expect(next.pieces.filter(p => !p.type.startsWith('power.'))).toHaveLength(5);
    expect(solve(next).solved).toBe(true);
  });
  it('easier: brings the kind of help that was asked for', () => {
    const at = { x: 12 * 16 + 3, y: 11 * 16 - 14 }, deaths = [at, at, at];
    const support = evolve(crossing(), 'easier', 1, { deaths, help: 'support' }), less = evolve(crossing(), 'easier', 1, { deaths, help: 'less' });
    expect(support.pieces.some(p => p.origin === 'helper')).toBe(true);
    expect(danger(support)).toBe(danger(crossing()));
    expect(danger(less)).toBeLessThan(danger(crossing()));
    for (const next of [support, less]) expect(solve(next).solved).toBe(true);
  });
  it('repairs a level that cannot be beaten', () => {
    const broken = { ...crossing(), pieces: [at('platform.plain', 1, 18, 12, { cols: 3 })] };
    expect(solve(broken).solved).toBe(false);
    for (const way of ['harder', 'easier'] as const) expect(solve(evolve(broken, way, 1)).solved).toBe(true);
  });
  it('stays beatable and valid over a long game', () => {
    let level = generate({ map: mapById('fake-down'), seed: 3, difficulty: 0.2 });
    for (let round = 1; round <= 10; round++) {
      level = evolve(level, round % 4 ? 'harder' : 'easier', round);
      expect(faults(level)).toEqual([]);
      expect(solve(level).solved).toBe(true);
    }
    expect(level.pieces.length).toBeLessThanOrEqual(21);
  }, 30_000); // ten levels, and other tests run beside it
});

describe('a margin that was proven before', () => {
  // seeds where a hazard used to leave only a pixel-perfect way through
  for (const [id, seed] of [['first-light', 18], ['happy-trees', 17], ['happy-trees', 20]] as const) {
    it(`is kept when a level gets harder: ${id}, seed ${seed}`, { timeout: 30_000 }, () => {
      const level = generate({ map: mapById(id), seed, difficulty: 0.3 });
      expect(solve(level, { margin: 3 }).solved).toBe(true);
      expect(solve(evolve(level, 'harder', seed), { margin: 3 }).solved).toBe(true);
    });
  }
});
