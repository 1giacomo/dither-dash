import { describe, expect, it, vi } from 'vitest';
import type { Level, Piece } from '../core/types';
import { makePiece } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import { solve } from './index';
import { proceed, track } from './solve';
import { canClimb } from './walls';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));
vi.mock('../pieces/platforms', async load => { const real = await load<any>(); return { ...real, PLATFORMS: [...real.PLATFORMS, ...(await import('./fakes')).FAKE_SUPPORTS] }; });
vi.mock('../pieces/hazards', async load => { const real = await load<any>(); return { ...real, HAZARDS: [...real.HAZARDS, ...(await import('./fakes')).FAKE_HAZARDS] }; });
vi.mock('../pieces/gadgets', async load => { const real = await load<any>(); return { ...real, GADGETS: [...real.GADGETS, ...(await import('./fakes')).FAKE_GADGETS] }; });

/** The gap on this map is 18 tiles wide, from column 7 to 24. Ground at row 12 on the right. */
const level = (...pieces: Piece[]): Level => ({
  mapId: 'fake-leftwards', seed: 1, difficulty: 0.5, start: { col: 28, row: 11 }, goal: { col: 3, row: 9 },
  pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })),
});
const at = (type: string, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, 1, col, row), ...extra });

function expectWin(l: Level) {
  const r = solve(l);
  expect(r.solved).toBe(true);
  expect(r.path).toHaveLength(r.inputs.length + 1);
  const w = createWorld(l);
  r.inputs.forEach((input, i) => {
    expect({ x: w.player.x, y: w.player.y }).toEqual(r.path[i]);
    stepWorld(w, input);
  });
  expect(w.player.finished).toBe(true);
  return r;
}

describe('solver', () => {
  it('knows when there is no way', () => {
    const r = solve(level());
    expect(r).toMatchObject({ solved: false, inputs: [], path: [] });
    expect(r.closest.length).toBeGreaterThan(0);
  });
  it('crosses on plain platforms, and gives the same answer twice', () => {
    const l = level(at('platform.plain', 20, 12), at('platform.plain', 14, 11), at('platform.plain', 9, 11));
    expect(expectWin(l)).toEqual(solve(l));
  });
  it('waits for a moving platform', () => {
    expectWin(level(at('platform.plain', 20, 12), at('fake.mover', 11, 11, { params: { way: 5, phase: 0.5 } })));
  });
  it('is quick on platforms that crumble', () => {
    expectWin(level(at('fake.crumbler', 20, 12), at('fake.crumbler', 15, 11), at('fake.crumbler', 10, 10)));
  });
  it('passes a hazard while it is off', () => {
    const wall = [7, 8, 9, 10].map(row => at('fake.blinker', 20, row, { rows: 3, cols: 2, row: row * 3 - 21 }));
    const r = expectWin(level(at('platform.plain', 18, 12, { cols: 6 }), at('platform.plain', 12, 11, { cols: 4 }), ...wall));
    expect(r.inputs.length).toBeGreaterThan(60);
  });
  it('uses a trampoline where no jump is high enough', () => {
    const high: Level = { ...level(at('fake.trampoline', 14, 15), at('platform.plain', 17, 9)), mapId: 'fake-up', start: { col: 12, row: 15 }, goal: { col: 23, row: 3 } };
    expect(solve({ ...high, pieces: [high.pieces[1]!] }).solved).toBe(false);
    const w = solve({ ...high, pieces: [...high.pieces, { ...at('platform.plain', 13, 7), id: 3 }, { ...at('platform.plain', 17, 5), id: 4 }] });
    expect(w.solved).toBe(true);
  });
  it('jumps again in mid-air where a gadget lends a jump', () => {
    const steps = [at('platform.plain', 12, 11, { cols: 4 })];
    expect(solve(level(...steps)).solved).toBe(false);
    expectWin(level(...steps, at('fake.airjump', 20, 9)));
  });
  it('keeps the asked distance from hazards', () => {
    const l = level(at('platform.plain', 18, 12, { cols: 6 }), at('hazard.spikes', 20, 11), at('platform.plain', 12, 11, { cols: 4 }));
    expect(solve(l, { margin: 3 }).solved).toBe(true);
  });
  // only once the movement has them
  it.skipIf(!canClimb)('climbs walls', () => {
    const up = (mapId: string, start: number, goal: Level['goal']): Level => ({ mapId, seed: 1, difficulty: 0.5, start: { col: start, row: 14 }, goal, pieces: [] });
    const cliff = expectWin(up('fake-cliff', 9, { col: 24, row: 6 })), shaft = expectWin(up('fake-shaft', 3, { col: 26, row: 3 }));
    expect(cliff.explored + shaft.explored).toBeLessThan(12_000);
  });
  it('knows which piece is which, also when the same one had another id before', () => {
    for (const id of [1, 7, 3]) {
      const l = level(at('fake.mover', 20, 12), at('platform.plain', 14, 11));
      l.pieces[0]!.id = id;
      expect(proceed(l, [], { tile: { col: 21, row: 11 }, there: (_, on) => on === id }, { maxStates: 500 }).solved).toBe(true);
    }
  });
  it('feels what a piece does to whoever stands on it, as the real simulation does', () => {
    const l = level(at('fake.glue', 17, 12, { cols: 6 }), at('platform.plain', 12, 11, { cols: 3 }));
    const r = proceed(l, [], { tile: { col: 13, row: 10 }, there: (_, on) => on === 2 }, { maxStates: 1500 });
    expect(r.solved).toBe(true);
    expect(track(l, r.inputs).at(-1)).toEqual(r.end);
  });
  it('stops at its limits', () => {
    expect(solve(level(), { maxStates: 50 }).explored).toBeLessThan(80);
    const began = performance.now();
    solve(level(at('fake.mover', 20, 12), at('fake.mover', 20, 9)), { maxStates: 1e7, maxMs: 30 });
    expect(performance.now() - began).toBeLessThan(1000);
  });
});
