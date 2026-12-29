import { describe, expect, it, vi } from 'vitest';
import { Rng } from '../core/rng';
import { mapById } from '../maps';
import { Board } from './board';
import { winningRuns } from './generate';
import { evolve, generate, solve } from './index';
import { isPower, offerPower } from './powers';
import { replay, track, withoutPowers } from './solve';
import { faults } from './testing';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

describe('power-ups in generated levels', { timeout: 60_000 }, () => {
  const levels = Array.from({ length: 30 }, (_, i) => generate({ map: mapById(['first-light', 'metro', 'happy-trees'][i % 3]!), seed: 500 + i, difficulty: (i % 5) / 4 }));
  const withOne = levels.filter(l => l.pieces.some(isPower));

  it('some have one, most have none', () => {
    expect(withOne.length).toBeGreaterThan(3);
    expect(withOne.length).toBeLessThan(20);
  });
  it('is only ever a bonus: the level can be beaten without it, past it and with it', () => {
    for (const l of withOne) {
      const bare = solve(withoutPowers(l));
      expect(bare.solved).toBe(true);
      const runs = winningRuns(l);
      expect(runs).toBeTruthy();
      for (const run of runs!) expect(replay(l, run)).toBeTruthy();
      expect(solve(l).needsPower).toBeUndefined();
      expect(faults(l)).toEqual([]);
    }
  });
  it('the same seed gives the same level', () => {
    for (const l of withOne.slice(0, 5)) expect(generate({ map: mapById(l.mapId), seed: l.seed, difficulty: l.difficulty })).toEqual(l);
  });
  it('making them harder or easier keeps them beatable without', () => {
    for (const l of withOne.slice(0, 6)) for (const way of ['harder', 'easier'] as const) {
      const next = evolve(l, way, 77);
      expect(winningRuns(next)).toBeTruthy();
      if (way === 'easier') expect(next.pieces.filter(isPower).map(p => p.type)).toEqual(l.pieces.filter(isPower).map(p => p.type));
    }
  });
  it('whoever is stuck gets one now and then', () => {
    const bare = levels.filter(l => !l.pieces.some(isPower) && l.difficulty >= 0.5).slice(0, 6);
    let gifts = 0;
    for (const [i, l] of bare.entries()) for (let seed = 1; seed <= 3 && !gifts; seed++) {
      const path = track(l, winningRuns(l)![0]!), next = evolve(l, 'easier', i * 40 + seed, { deaths: [path[Math.floor(path.length / 2)]!] });
      const gift = next.pieces.filter(isPower);
      expect(winningRuns(next)).toBeTruthy();
      if (gift.length) { gifts++; expect(gift[0]!.origin).toBe('helper'); }
    }
    expect(gifts).toBeGreaterThan(0);
  });
  it('they are not always the same', () => {
    const found = new Set<string>();
    levels.slice(0, 12).forEach((l, i) => {
      const board = new Board(structuredClone(withoutPowers(l))), piece = offerPower(board, new Rng(i * 31), winningRuns(l)!, { margin: 0, walls: true });
      if (piece) found.add(piece.type);
    });
    expect(found.size).toBeGreaterThan(3);
  });
});
