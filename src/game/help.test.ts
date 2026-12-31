import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level, Piece, Vec } from '../core/types';
import { makePiece } from '../pieces';
import { Help } from './help';

const spikes = makePiece('hazard.spikes', 1, 5, 5), step = (id: number): Piece => ({ ...makePiece('platform.plain', id, 9 + id, 9), origin: 'helper' });
const level = (...pieces: Piece[]): Level => ({ mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces });
const before = level(spikes), once = level(spikes, step(1)), twice = level(spikes, step(1), step(2));
const at = (x: number): Vec => ({ x, y: 50 });

let made: { level: Level; difficulty: number; falls: readonly Vec[]; waited: boolean; done(l: Level): Promise<void>; fail(): Promise<void> }[] = [];
const soon = async () => { for (let i = 0; i < 5; i++) await null; };
const help = () => new Help((level, difficulty, falls, waited) => new Promise((resolve, reject) => {
  made.push({ level, difficulty, falls, waited, done: l => { resolve(l); return soon(); }, fail: () => { reject(new Error('no')); return soon(); } });
}));
beforeEach(() => { made = []; });

describe('help', () => {
  it('is offered once it is there, and is taken with the difficulty that belongs to it', async () => {
    const h = help();
    expect([h.offered, h.take()]).toEqual([false, null]);
    h.offer(before, 0.5, 0.45, [at(1)]);
    expect([h.offered, h.take(), h.refused]).toEqual([false, null, false]);
    await made[0]!.done(once);
    expect([h.offered, h.refused, h.again]).toEqual([true, true, false]);
    expect(h.take()).toEqual({ level: once, difficulty: 0.45 });
    expect([h.offered, h.refused, h.again]).toEqual([false, false, true]);
  });
  it('comes with more, for whoever asks, but says nothing about that before the next falls', async () => {
    const h = help();
    h.offer(before, 0.5, 0.45, [at(1)]); await made[0]!.done(once); h.take();
    expect(made[1]).toMatchObject({ level: once, falls: [at(1)], waited: false });
    expect(made[1]!.difficulty).toBeCloseTo(0.4);
    await made[1]!.done(twice);
    expect(h.offered).toBe(false);
    h.offer(once, 0.45, 0.39, [at(2)]);
    expect([h.offered, h.refused, made[2]!.falls]).toEqual([true, false, [at(1), at(2)]]);
    expect(h.take()!.level).toBe(twice); // what was there already, while something better is worked out
  });
  it('fits the newest falls when nobody has taken the first', async () => {
    const h = help(), other = level(spikes, step(7));
    h.offer(before, 0.5, 0.45, [at(1)]); await made[0]!.done(once);
    h.offer(before, 0.5, 0.44, [at(2)]); await made[1]!.done(other);
    expect(h.take()).toEqual({ level: other, difficulty: 0.44 });
  });
  it('is not offered when there is none', async () => {
    const h = help(), said = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.offer(before, 0.5, 0.45, []); await made[0]!.done(structuredClone(before));
    expect(h.offered).toBe(false);
    h.offer(before, 0.5, 0.45, []); await made[1]!.fail();
    expect([h.offered, said.mock.calls.length]).toEqual([false, 1]);
    said.mockRestore();
  });
  it('goes away with a no, and comes again with the next falls', async () => {
    const h = help(), other = level(spikes, step(7));
    h.offer(before, 0.5, 0.45, [at(1)]); await made[0]!.done(once);
    h.offer(before, 0.5, 0.45, [at(2)]);
    h.refuse();
    await made[1]!.done(twice); // it was on its way already
    expect([h.offered, h.take(), h.refused]).toEqual([false, null, true]);
    h.offer(before, 0.5, 0.45, [at(3)]); await made[2]!.done(other);
    expect([h.offered, made[2]!.falls.length]).toEqual([true, 3]);
    h.take();
    expect(h.refused).toBe(false);
  });
  it('belongs to the level it was made for, also when somebody changes that', async () => {
    const h = help();
    h.offer(before, 0.5, 0.45, [at(1)]);
    expect(h.suits(before)).toBe(false);
    await made[0]!.done(once);
    expect([h.suits(before), h.suits(structuredClone(before))]).toEqual([true, false]);
    h.take(); await made[1]!.done(twice);
    expect([h.suits(before), h.suits(once)]).toEqual([false, true]);
  });
  it('for one level is no help on another', async () => {
    const h = help();
    h.offer(before, 0.5, 0.45, [at(1)]); await made[0]!.done(once);
    h.offer(before, 0.5, 0.44, [at(1)]);
    h.clear();
    await made[1]!.done(once);
    expect([h.offered, h.take(), h.again]).toEqual([false, null, false]);
  });
});
