import { describe, expect, it, vi } from 'vitest';
import { overlaps, pieceRect } from '../core/geometry';
import type { Level, Piece } from '../core/types';
import { makePiece } from '../pieces';
import { isFrozen } from '../pieces/powers/act';
import { createWorld, stepWorld } from '../sim/world';
import { isOpen, type Way } from './block';
import { evolve, pack, solve } from './index';
import { canUseIt, isPower } from './powers';
import { proceed, track } from './solve';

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

describe('the solver and power-ups', () => {
  for (const key of ['jetpack', 'glider', 'airjump', 'dash', 'blink']) it(`finds the way that needs it, and says so: ${key}`, () => {
    const l = level(at(`power.${key}`, 25, 11, { params: { amount: 3 } })), r = solve(l);
    expect(solve(l, { powers: false }).solved).toBe(false);
    expect(r).toMatchObject({ solved: true, needsPower: true });
    const { won, used } = plays(l, r.inputs);
    expect(won).toBe(true);
    expect(used).toContain('use');
  });
  it('knows when a power-up is not enough', () => {
    for (const key of ['airjump', 'dash', 'blink', 'glider', 'star', 'shield', 'freeze', 'slow']) {
      expect(solve(level(at(`power.${key}`, 25, 11, { params: { amount: 1 } })), { maxStates: 2500 }).solved, key).toBe(false);
    }
  });
  it('never calls a level beatable that takes a hit', () => {
    // spikes from edge to edge, on a floor that leads all the way
    const spikes = [at('platform.plain', 7, 12, { cols: 18 }), ...[9, 12, 15, 18, 21].map(col => at('hazard.spikes', col, 11, { cols: 3 }))];
    expect(solve(level(at('power.shield', 25, 11, { params: { amount: 1 } }), ...spikes), { maxStates: 4000 }).solved).toBe(false);
  });
  it('runs through spikes while invincible, as long as that lasts', () => {
    const spikes = [at('platform.plain', 7, 12, { cols: 18 }), ...[9, 12, 15, 18, 21].map(col => at('hazard.spikes', col, 11, { cols: 3 }))];
    const star = (amount: number) => level(at('power.star', 25, 11, { params: { amount } }), ...spikes), r = solve(star(4));
    expect(r).toMatchObject({ solved: true, needsPower: true });
    expect(plays(star(4), r.inputs).won).toBe(true);
    expect(solve(star(0.5), { maxStates: 4000 }).solved).toBe(false);
  });
  it('gets over frozen spikes', () => {
    const spikes = [at('platform.plain', 7, 12, { cols: 18 }), ...[9, 12, 15, 18, 21].map(col => at('hazard.spikes', col, 11, { cols: 3 }))];
    const frozen = level(at('power.freeze', 25, 11), ...spikes), r = solve(frozen);
    expect(r).toMatchObject({ solved: true, needsPower: true });
    expect(plays(frozen, r.inputs).won).toBe(true);
  });
  /** What the run stood on, or jumped off, while everything was frozen. */
  function frozenSteps(l: Level, inputs: ReturnType<typeof solve>['inputs']): Set<number> {
    const w = createWorld(l), on = new Set<number>();
    for (const input of inputs) { stepWorld(w, input); if (isFrozen(w.player) && w.player.grounded) on.add(w.player.groundPiece); }
    return on;
  }
  it('crosses on spiked balls that are frozen, and only then', () => {
    const balls = [20, 15, 10].map(col => at('hazard.spikeball', col, 11));
    const l = level(at('power.freeze', 25, 11), ...balls), r = solve(l);
    expect(r).toMatchObject({ solved: true, needsPower: true });
    expect(plays(l, r.inputs).won).toBe(true);
    expect([...frozenSteps(l, r.inputs)].filter(id => id > 1).length).toBeGreaterThan(1);
    // too short a freeze is no help, and neither is being invincible: that makes nothing solid
    expect(solve(level(at('power.freeze', 25, 11, { params: { amount: 0.5 } }), ...balls), { maxStates: 4000 }).solved).toBe(false);
    expect(solve(level(at('power.star', 25, 11, { params: { amount: 3 } }), ...balls), { maxStates: 4000 }).solved).toBe(false);
  });
  it('waits for the laser to be on, and runs across on the beam', () => {
    const laser = at('hazard.laser', 24, 11, { rot: 3 }), beam = (on: number, off: number) =>
      level(at('power.freeze', 25, 9), { ...laser, params: { ...laser.params, range: 15, on, off } });
    const l = beam(1, 1.5), r = solve(l);
    expect(r).toMatchObject({ solved: true, needsPower: true });
    expect(plays(l, r.inputs).won).toBe(true);
    expect(frozenSteps(l, r.inputs)).toContain(2);
  });
  it('knows that a frozen hazard is in the way as well: nobody walks through', () => {
    // a block of saws on a floor that leads all the way: too high to jump over, and too thick to run through right after it thaws
    const floor = at('platform.plain', 7, 12, { cols: 18 }), saws = [0, 4, 8].flatMap(row => [9, 13, 17].map(col => at('hazard.saw', col, row, { cols: 4, rows: 4 })));
    const l = level(at('power.freeze', 25, 11), floor, ...saws), star = level(at('power.star', 25, 11, { params: { amount: 4 } }), floor, ...saws);
    expect(solve(star)).toMatchObject({ solved: true, needsPower: true });
    const r = solve(l, { maxStates: 4000 });
    if (r.solved) expect(track(l, r.inputs).some(v => v.y < 0)).toBe(true); // over the top, off their sides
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

describe('closing a way that needs a power-up', () => {
  // steps all the way across, and a jetpack to fly over them
  const steps = level(at('platform.plain', 20, 12), at('platform.plain', 14, 11), at('platform.plain', 9, 11), at('power.jetpack', 25, 11));
  const jetpack = steps.pieces.find(isPower)!;
  /** Over the top with the jetpack, as a player would. */
  const flight = (): Way => {
    const got = proceed(steps, [], { tile: { col: jetpack.col, row: jetpack.row }, inAir: true, there: p => p.power > 0 }, {});
    const up = proceed(steps, got.inputs, { tile: { col: 18, row: 4 }, inAir: true, there: p => p.y < 80 }, {});
    const { inputs, solved } = proceed(steps, up.inputs, null, {});
    expect(solved).toBe(true);
    return { path: track(steps, inputs), keys: pack(inputs) };
  };
  it('closes it and still leaves the power-up there, if at all possible', () => {
    const way = flight();
    expect(isOpen(steps, way)).toBe(true);
    expect(isOpen({ ...steps, pieces: steps.pieces.filter(p => !isPower(p)) }, way)).toBe(false);
    let kept = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const next = evolve(steps, 'harder', seed, { close: way });
      expect(next.closed).toBe(1);
      expect(isOpen(next, way)).toBe(false);
      expect(solve(next).solved).toBe(true);
      expect(solve(next).needsPower).toBeUndefined();
      if (next.pieces.some(isPower)) kept++;
      expect(evolve(steps, 'harder', seed).pieces.some(isPower)).toBe(true);
    }
    expect(kept).toBeGreaterThanOrEqual(4);
  });
});

describe('harder and easier, for a level that somebody built', () => {
  it('leave a level alone that is about a power-up', () => {
    const gap = level(at('power.jetpack', 25, 11, { params: { amount: 3 }, origin: 'edited' }));
    for (const way of ['harder', 'easier'] as const) expect(evolve(gap, way, 1)).toEqual(gap);
  });
  it('never take a power-up away that somebody placed, nor cover it', () => {
    const shield = at('power.shield', 21, 11, { origin: 'edited' });
    const l = level(at('platform.plain', 20, 12), at('platform.plain', 14, 11), at('platform.plain', 9, 11), shield);
    for (let seed = 1; seed <= 6; seed++) {
      const next = evolve(l, 'harder', seed), there = next.pieces.filter(isPower);
      expect(there).toMatchObject([{ type: 'power.shield', col: 21, row: 11, origin: 'edited' }]);
      expect(next.pieces.filter(p => p !== there[0] && overlaps(pieceRect(p), pieceRect(shield)))).toEqual([]);
      expect(solve(next).solved).toBe(true);
    }
  });
});
