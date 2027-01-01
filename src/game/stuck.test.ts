import { describe, expect, it } from 'vitest';
import { STEP, TILE } from '../core/constants';
import { lessonLevels } from './ready';
import type { Game } from './game';
import { LOST, Stuck } from './stuck';

function playing(level = { mapId: 'first-light', start: { col: 2, row: 10 } }) {
  let tick = () => {};
  const player = { x: 30 * TILE, y: 100, vx: 50, grounded: true }, state = { counts: true };
  const game = { level, world: { player, time: 0 }, status: 'playing', on: (_: string, f: () => void) => { tick = f; } };
  const stuck = new Stuck(game as unknown as Game, () => state.counts);
  /** Back and forth between places that lie this far apart. */
  const play = (seconds: number, far = 20) => {
    const { x } = player;
    for (let i = 0; i < seconds / STEP; i++) { player.x = x + (i % 40 < 20 ? 0 : far); game.world.time += STEP; tick(); }
    player.x = x;
  };
  return { game, player, stuck, play, state };
}

describe('somebody who is stuck', () => {
  it('has tried for a while without getting anywhere new', () => {
    const { stuck, play, player } = playing();
    play(LOST - 1);
    expect(stuck.now).toBe(false);
    play(2);
    expect(stuck.now).toBe(true);
    player.x -= 5 * TILE; // a way out after all
    play(STEP);
    expect(stuck.now).toBe(false);
  });
  it('is not somebody who is only waiting for the right moment', () => {
    const { stuck, play, player } = playing();
    player.vx = 0;
    play(LOST + 2, 0);
    expect(stuck.now).toBe(false);
    play(LOST, 0); // but that is no waiting any more
    expect(stuck.now).toBe(true);
  });
  it('has nothing to gain from starting again right next to the start', () => {
    const { stuck, play, player } = playing();
    player.x = 4 * TILE; player.y = 10 * TILE;
    play(LOST + 2);
    expect(stuck.now).toBe(false);
  });
  it('is somebody else after starting again, and when the level has changed', () => {
    for (const change of ['try', 'level'] as const) {
      const { stuck, play, game } = playing();
      play(LOST + 1);
      if (change === 'try') game.world.time = 0; else game.level = { ...game.level };
      play(1);
      expect(stuck.now, change).toBe(false);
      play(LOST);
      expect(stuck.now, change).toBe(true);
    }
  });
  it('is nobody while nobody plays, after a fall, or in a lesson', () => {
    const away = playing(), dead = playing(), lesson = playing(lessonLevels()[2]!);
    away.state.counts = false;
    for (const one of [away, dead, lesson]) one.play(LOST + 2);
    expect(dead.stuck.now).toBe(true);
    dead.game.status = 'dead';
    expect([away, dead, lesson].map(one => one.stuck.now)).toEqual([false, false, false]);
  });
});
