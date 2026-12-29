import { describe, expect, it } from 'vitest';
import type { Level, Piece } from '../core/types';
import { MAPS } from '../maps';
import { makePiece } from '../pieces';
import { changes, describeChange, isEdited, newRun, Rounds, START } from './rounds';

const level = (...pieces: Piece[]): Level =>
  ({ mapId: MAPS[0]!.id, seed: 1, difficulty: 0.2, start: { col: 0, row: 0 }, goal: { col: 9, row: 0 }, pieces });
const plain = makePiece('platform.plain', 1, 4, 9), spikes = makePiece('hazard.spikes', 2, 8, 9);

describe('rounds', () => {
  it('get harder with every win and then move to another scenario', () => {
    const r = new Rounds(), start = r.difficulty, seen: string[] = [];
    for (let i = 0; i < 12; i++) seen.push(r.won(20).level);
    const first = seen.indexOf('new');
    expect(first).toBeGreaterThan(1);
    expect(seen.slice(0, first + 2)).toEqual([...Array(first).fill('harder'), 'new', 'harder']);
    expect(r.round).toBe(13);
    expect(r.difficulty).toBeGreaterThan(start);
  });
  it('bring help sooner or later when the player keeps dying', () => {
    const r = new Rounds(), seen = Array.from({ length: 12 }, (_, i) => r.died({ x: i, y: 0 }).level);
    expect(seen[0]).toBe('same');
    expect(seen).toContain('easier');
    expect(r.deaths).toBe(12);
    expect(r.deathSpots.at(-1)).toEqual({ x: 11, y: 0 });
    r.changed();
    expect([r.deaths, r.deathSpots.length]).toEqual([12, 0]);
  });
  it('remember the best run, and say once when it is beaten', () => {
    const r = new Rounds();
    r.begin(newRun());
    expect(Array.from({ length: 4 }, () => r.won(20).record)).toEqual([undefined, undefined, undefined, undefined]);
    expect([r.round, r.best]).toEqual([5, 5]);
    r.begin(newRun(r.best));
    expect([r.round, r.best, r.difficulty]).toEqual([1, 5, START]);
    expect(Array.from({ length: 6 }, () => r.won(20).record)).toEqual([undefined, undefined, undefined, undefined, true, undefined]);
    // after a break it is still the same record
    const again = new Rounds();
    again.begin(r.standing);
    expect([again.won(20).record, again.best]).toEqual([undefined, 8]);
  });
  it('go on where they were', () => {
    const r = new Rounds();
    r.begin({ round: 12, best: 23, record: false, difficulty: 0.55 });
    expect(r.standing).toEqual({ round: 12, best: 23, record: false, difficulty: 0.55 });
  });
  it('are not counted for skipping, and lessons do not make it harder', () => {
    const r = new Rounds();
    r.skipped();
    expect(r.round).toBe(1);
    expect(r.learned()).toEqual({ level: 'new', difficulty: START });
    expect(r.round).toBe(2);
  });
  it('count deaths per round and in total', () => {
    const r = new Rounds();
    r.died({ x: 0, y: 0 }); r.won(5); r.died({ x: 0, y: 0 });
    expect([r.deaths, r.totalDeaths, r.deathSpots.length]).toEqual([1, 2, 1]);
  });
  it('say when the player went the same way again, but not on another map', () => {
    const r = new Rounds(), way = { path: Array.from({ length: 90 }, (_, i) => ({ x: 20 + i * 4, y: 100 })) }, run = { way, level: level(plain) };
    expect(r.won(5, false, run).close).toBeUndefined();
    expect(r.won(5, false, run)).toMatchObject({ level: 'harder', close: way, why: 'again' });
    r.skipped();
    expect(r.won(5, false, run).close).toBeUndefined();
  });
  it('say when the player keeps going over everything, and how they got through', () => {
    // in the middle of the screen, or right above it
    const r = new Rounds(), path = (y: number) => ({ path: Array.from({ length: 90 }, (_, i) => ({ x: 20 + i * 4, y })) }), run = (y: number) => ({ way: path(y), level: level(plain, spikes) });
    const seen = [-30, -40, -60].map(y => r.won(5, false, run(y)));
    expect(seen.map(n => !!n.sky)).toEqual([false, false, true]);
    expect(seen[2]).toMatchObject({ level: 'harder', why: 'over', close: path(-60), went: path(-60) });
    expect(new Rounds().won(5, false, run(100))).toMatchObject({ went: path(100) });
  });
  it('leave levels made by hand alone', () => {
    const r = new Rounds(), before = r.difficulty;
    for (let i = 0; i < 12; i++) expect(r.died({ x: 0, y: 0 }, true).level).toBe('same');
    expect(r.won(1, true).level).toBe('same');
    expect([r.round, r.difficulty]).toEqual([1, before]);
    expect(isEdited(level(plain))).toBe(false);
    expect(isEdited(level(plain, { ...spikes, origin: 'edited' }))).toBe(true);
  });
});

describe('changes between two versions', () => {
  it('are found by what a piece is, not by its number', () => {
    expect(changes(level(plain), level({ ...plain, id: 7 }, spikes))).toEqual({ added: [spikes], removed: [] });
    expect(changes(level(plain, spikes), level(plain)).removed).toEqual([spikes]);
  });
  it('are told in plain words', () => {
    expect(describeChange(level(), level(spikes), 'harder')).toBe('New: Spikes');
    expect(describeChange(level(), level(plain), 'easier')).toBe('Some help: Platform');
    expect(describeChange(level(spikes), level(), 'easier')).toBe('Some help: no more Spikes');
    expect(describeChange(level(), level(), 'harder')).toBe('Once more');
    const shield = makePiece('power.shield', 3, 5, 5);
    expect(describeChange(level(shield), level({ ...shield, col: 7, rounds: 1 }, spikes), 'harder')).toBe('New: Spikes');
    expect(describeChange(level(), { ...level(spikes), closed: 1 }, 'harder', 'again')).toBe('Same way again? Closed');
    expect(describeChange({ ...level(), closed: 1 }, { ...level(spikes), closed: 2 }, 'harder', 'shortcut')).toBe('Shortcut closed');
    const fence = makePiece('block.fence', 4, 12, 0);
    expect(describeChange(level(plain), { ...level(plain, spikes, fence), closed: 1 }, 'harder', 'over')).toBe('No way over the top');
    expect(describeChange(level(plain, fence), level(plain, spikes), 'harder')).toBe('The sky is open again');
  });
});
