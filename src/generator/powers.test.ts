import { describe, expect, it, vi } from 'vitest';
import type { Level, Piece } from '../core/types';
import { makePiece } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import { solve } from './index';
import { canUseIt } from './powers';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

/** The gap on this map is 18 tiles wide, from column 7 to 24, and too wide to jump. */
const level = (...pieces: Piece[]): Level => ({
  mapId: 'fake-leftwards', seed: 1, difficulty: 0.5, start: { col: 28, row: 11 }, goal: { col: 3, row: 9 },
  pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })),
});
const at = (type: string, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, 1, col, row), ...extra });

/** Plays the solver's run in the real game. */
function plays(l: Level, inputs: ReturnType<typeof solve>['inputs']) {
  const w = createWorld(l), used = new Set<string>();
  for (const input of inputs) for (const e of stepWorld(w, input)) if (e.type === 'power') used.add(e.what);
  return { won: w.player.finished, used };
}

describe('the solver and power-ups', { timeout: 60_000 }, () => {
  for (const key of ['jetpack', 'glider', 'airjump', 'dash', 'blink']) it(`finds the way that needs it, and says so: ${key}`, () => {
    const l = level(at(`power.${key}`, 25, 11, { params: { amount: 3 } })), r = solve(l);
    expect(solve(l, { powers: false }).solved).toBe(false);
    expect(r).toMatchObject({ solved: true, needsPower: true });
    const { won, used } = plays(l, r.inputs);
    expect(won).toBe(true);
    expect(used).toContain('use');
  });
  it('knows when a power-up is not enough', () => {
    for (const key of ['airjump', 'dash', 'blink', 'glider', 'star', 'shield', 'save', 'freeze', 'slow']) {
      expect(solve(level(at(`power.${key}`, 25, 11, { params: { amount: 1 } })), { maxStates: 2500 }).solved, key).toBe(false);
    }
  });
  it('never calls a level beatable that takes a hit or a save point', () => {
    // spikes from edge to edge, on a floor that leads all the way
    const spikes = [at('platform.plain', 7, 12, { cols: 18 }), ...[9, 12, 15, 18, 21].map(col => at('hazard.spikes', col, 11, { cols: 3 }))];
    for (const key of ['shield', 'save']) {
      const r = solve(level(at(`power.${key}`, 25, 11, { params: { amount: 1 } }), ...spikes), { maxStates: 4000 });
      expect(r.solved, key).toBe(false);
    }
  });
  it('says nothing about power-ups when it works without', () => {
    const l = level(at('power.jetpack', 25, 11), at('platform.plain', 20, 12), at('platform.plain', 14, 11), at('platform.plain', 9, 11)), r = solve(l);
    expect(r.solved).toBe(true);
    expect(r.needsPower).toBeUndefined();
    expect(plays(l, r.inputs).won).toBe(true);
  });
  it('is right about moving pieces after a freeze', () => {
    const l = level(at('power.freeze', 26, 11), at('platform.moving', 20, 12), at('platform.moving', 13, 11), at('platform.plain', 8, 11)), r = solve(l);
    expect(r.solved).toBe(true);
    expect(plays(l, r.inputs).won).toBe(true);
    // the same with a run that surely picks it up
    expect(canUseIt(l, l.pieces[0]!, { margin: 0, walls: true })).toBe(true);
  });
});
