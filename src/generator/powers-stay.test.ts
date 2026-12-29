import { describe, expect, it, vi } from 'vitest';
import { Rng } from '../core/rng';
import type { Level, Piece } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { Board } from './board';
import { isOpen } from './block';
import { safety, winningRuns } from './generate';
import { evolve, generate, solve } from './index';
import { play, taker } from './players';
import { isPower, offerPower } from './powers';
import { replay, withoutPowers } from './solve';
import { faults } from './testing';
import { climbs } from './walls';

vi.mock('../maps', async load => (await import('./fakes')).withMaps(await load()));

/** A generated level with a power-up in it: the first from this seed on that has a good place for one. */
function gifted(mapId: string, from: number, difficulty: number): Level {
  for (let seed = from; seed < from + 8; seed++) {
    const level = generate({ map: mapById(mapId), seed, difficulty });
    level.pieces = level.pieces.filter(p => !isPower(p));
    if (offerPower(new Board(level), new Rng(seed), winningRuns(level)!, { margin: safety(difficulty), walls: climbs(difficulty) })) return level;
  }
  throw new Error(`no place for a power-up in ${mapId}`);
}
const power = (l: Level): Piece | undefined => l.pieces.find(isPower);

describe('whoever gets a power-up keeps it', () => {
  // the player takes it every time, and so goes the same way again and again
  const games = ([['first-light', 900, 0.2], ['happy-trees', 902, 0.6], ['cloud-nine', 904, 0.4], ['last-fragments', 953, 0.4]] as const)
    .map(([map, seed, difficulty]) => ({ map, rounds: play(gifted(map, seed, difficulty), taker, 5, seed) }));

  it('for five rounds, nearly always', () => {
    const stayed = games.map(({ rounds }) => rounds.filter(r => power(r.level)?.type === power(rounds[0]!.level)!.type).length);
    expect(stayed.reduce((a, b) => a + b, 0) / stayed.length).toBeGreaterThanOrEqual(4);
  });
  it('where it was, or close by', () => {
    for (const { rounds } of games) for (const [i, r] of rounds.entries()) {
      const was = i ? power(rounds[i - 1]!.level) : undefined, is = power(r.level);
      if (!was || !is) continue;
      expect(Math.abs(is.col - was.col)).toBeLessThanOrEqual(5);
      expect(Math.abs(is.row - was.row)).toBeLessThanOrEqual(3);
    }
  });
  it('while the level still changes around it, and closes ways', () => {
    for (const { rounds } of games) expect(rounds.at(-1)!.level.pieces).not.toEqual(rounds[0]!.level.pieces);
    expect(games.some(({ rounds }) => rounds.at(-1)!.level.closed)).toBe(true);
    for (const { rounds } of games) for (const [i, r] of rounds.entries()) {
      const next = rounds[i + 1]?.level;
      if (next && r.why && (next.closed ?? 0) > (r.level.closed ?? 0)) expect(isOpen(next, r.way!)).toBe(false);
    }
  });
  it('and never needs it: every level can be beaten without, past it and with it there', () => {
    for (const { map, rounds } of games) for (const { level } of rounds) {
      expect(faults(level), map).toEqual([]);
      expect(solve(withoutPowers(level)).solved, map).toBe(true);
      const past = solve(level);
      expect(past, map).toMatchObject({ solved: true });
      expect(past.needsPower).toBeUndefined();
      expect(replay(level, past.inputs)).toBeTruthy();
    }
  });
  it('and how long it has been there is saved with the level', () => {
    for (const { rounds } of games) for (const [i, { level }] of rounds.entries()) {
      const p = power(level);
      if (p) expect(p.rounds ?? 0).toBe(i);
    }
    const level = games[0]!.rounds[1]!.level, copy = JSON.parse(JSON.stringify(level)) as Level;
    expect(evolve(copy, 'harder', 5)).toEqual(evolve(level, 'harder', 5));
  });
});

describe('after five rounds', () => {
  const at = (type: string, id: number, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, id, col, row), ...extra });
  const level = (rounds?: number): Level => ({
    mapId: 'fake-leftwards', seed: 1, difficulty: 0.5, start: { col: 28, row: 11 }, goal: { col: 3, row: 9 },
    pieces: [at('platform.plain', 1, 20, 12), at('platform.plain', 2, 14, 11), at('platform.plain', 3, 9, 11), at('power.shield', 4, 21, 9, rounds === undefined ? {} : { rounds })],
  });
  const seeds = Array.from({ length: 8 }, (_, i) => i + 1);
  it('it may go, but not before', () => {
    for (const seed of seeds) expect(evolve(level(3), 'harder', seed).pieces.some(isPower)).toBe(true);
    const old = seeds.filter(seed => evolve(level(4), 'harder', seed).pieces.some(isPower)).length;
    expect(old).toBeGreaterThan(0);
    expect(old).toBeLessThan(seeds.length);
  });
  it('and help never takes it away, nor counts as a round', () => {
    for (const seed of seeds.slice(0, 3)) expect(evolve(level(9), 'easier', seed).pieces.find(isPower)).toMatchObject({ type: 'power.shield', rounds: 9 });
  });
});
