import { describe, expect, it } from 'vitest';
import type { InputFrame, Level } from '../core/types';
import { mapById } from '../maps';
import { readyLevels } from '../game/ready';
import { createWorld, stepWorld } from '../sim/world';
import { onward } from './onward';
import { pack, unpack } from './tape';

const keys = (over: Partial<InputFrame> = {}): InputFrame => ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });

describe('the way on from the middle of a run', () => {
  it('is there on every map, from where somebody stood on their way to the goal', () => {
    for (const level of readyLevels()) {
      const world = createWorld(level), stood: number[] = [], tape = level.proof!;
      for (const input of unpack(tape)) { stepWorld(world, input); if (world.player.grounded && !world.player.finished) stood.push(world.tick); }
      const tick = stood[Math.floor(stood.length * 0.6)]!;
      expect(onward(level, tape, [tick]), level.mapId).toBe(tick);
    }
  });
  it('is not there from a place nobody gets away from, and then an earlier one counts', () => {
    // a gap that is much too wide, and only the flag on this side can be reached
    const { row } = mapById('first-light').starts[1]!, here = { col: 3, row }, level: Level = { mapId: 'first-light', seed: 1, difficulty: 0.5, start: here, goal: { col: 6, row }, pieces: [] };
    const tape = pack(Array.from({ length: 30 }, () => keys()));
    expect(onward(level, tape, [20])).toBe(20);
    expect(onward({ ...level, goal: { col: 44, row: 1 } }, tape, [20, 10], 400)).toBeNull();
    // falling already at the first tick that is asked for
    const off = pack([...Array.from({ length: 10 }, () => keys()), ...Array.from({ length: 400 }, () => keys({ left: true, run: true })), ...Array.from({ length: 400 }, () => keys({ right: true, run: true }))]);
    const world = createWorld(level);
    for (const input of unpack(off)) stepWorld(world, input);
    expect(world.player.dead || world.player.finished).toBe(true);
    expect(onward(level, off, [800, 8])).toBe(8);
  });
});
