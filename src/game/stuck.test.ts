import { describe, expect, it, vi } from 'vitest';
import { STEP } from '../core/constants';
import type { InputFrame, Level } from '../core/types';
import { lessonLevel, LESSONS } from '../maps/lessons';
import { createWorld, stepWorld } from '../sim/world';
import type { Game } from './game';
import { READY } from './ready';
import { IN_TRAP, LOST, Stuck } from './stuck';

const RIGHT: InputFrame = { left: false, right: true, up: false, down: false, jump: false, run: true }, NONE = { ...RIGHT, right: false, run: false };

function playing(level: Level, known = false) {
  const on: Record<string, () => void> = {}, learned = vi.fn(), announce = vi.fn(), state = { counts: true };
  const game = { level, world: createWorld(level), status: 'playing', on: (type: string, f: () => void) => { on[type] = f; } };
  const stuck = new Stuck(game as unknown as Game, known, { learned, announce, counts: () => state.counts });
  const play = (seconds: number, keys = NONE) => { for (let i = 0; i < seconds / STEP; i++) { stepWorld(game.world, keys); on.tick!(); } };
  const restart = () => { stuck.used(); game.world = createWorld(level); };
  return { game, stuck, play, restart, learned, announce, state };
}
const trap = lessonLevel(LESSONS.find(l => l.trap)!);
/** Nothing in it hurts, so somebody can stand around. */
const calm: Level = { ...READY.levels[0]!, pieces: [] };

describe('somebody who is stuck', () => {
  it('in the trap is told after a moment, once, and it goes away with a new start', () => {
    const { stuck, play, restart, learned, announce } = playing(trap);
    play(0.5);
    expect(stuck.trapped).toBe(false);
    play(3, RIGHT);
    expect(stuck.trapped).toBe(true);
    expect(announce).toHaveBeenCalledTimes(1);
    restart();
    expect([stuck.trapped, learned.mock.calls.length]).toEqual([false, 1]);
  });
  it('sees the sign in the trap also when they know the key', () => {
    const { stuck, play } = playing(trap, true);
    play(2 + IN_TRAP, RIGHT);
    expect(stuck.trapped).toBe(true);
  });
  it('anywhere else is told when one try takes too long, until they have used the key', () => {
    const { stuck, play, restart, learned } = playing(calm);
    play(LOST - 1);
    expect(stuck.lost).toBe(false);
    play(1.1);
    expect(stuck.lost).toBe(true);
    restart();
    play(LOST + 1);
    expect([stuck.lost, learned.mock.calls.length]).toEqual([false, 1]);
  });
  it('is not told what they know already, or while nobody plays', () => {
    const wise = playing(calm, true);
    wise.play(LOST + 1);
    expect(wise.stuck.lost).toBe(false);
    const away = playing(calm);
    away.state.counts = false;
    away.play(LOST + 1);
    away.restart();
    expect([away.stuck.lost, away.learned.mock.calls.length]).toEqual([false, 0]);
  });
});
