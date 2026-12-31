import { describe, expect, it } from 'vitest';
import type { CharacterDef, InputFrame, Level } from '../core/types';
import { stepWorld, createWorld } from '../sim/world';
import type { Game } from './game';
import { lessonLevels, winning } from './ready';
import { Title } from './title';

const who = (id: string) => ({ id }) as CharacterDef;
const NONE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

/** The part of the game that the title talks to, with a tick that works like the real one. */
function fakeGame(calm = false) {
  const game = {
    calm, time: 0, mode: 'play', status: 'playing', waiting: false as false | string, character: who('nobody'),
    level: null as unknown as Level, world: null as unknown as ReturnType<typeof createWorld>,
    pilot: null as ((own: () => InputFrame) => InputFrame) | null,
    /** What the player holds down. A press that is over is gone, like on the keyboard. */
    held: { ...NONE }, readInput: () => game.held, seen: [] as InputFrame[],
    overlay: () => () => {},
    setLevel(level: Level) { game.level = level; game.world = createWorld(level); game.world.player.jumpHeld = true; game.status = 'playing'; game.pilot = null; game.waiting = false; },
    freshKeys() { game.world.player.jumpHeld = false; },
    tick(n = 1) {
      for (; n > 0; n--) {
        if (game.waiting) continue;
        const input = game.pilot ? game.pilot(game.readInput) : game.readInput();
        game.seen.push(input);
        for (const e of stepWorld(game.world, input)) if (e.type === 'finish') game.status = 'won'; else if (e.type === 'die') game.status = 'dead';
      }
    },
  };
  return game;
}
const open = (calm = false) => {
  const game = fakeGame(calm), title = new Title(game as unknown as Game), levels = lessonLevels();
  title.open({ kind: 'demo', levels, cast: [who('a'), who('b')] });
  return { game, title, levels };
};

/** Runs the demo until it has jumped and landed again. */
const landed = (game: ReturnType<typeof fakeGame>) => {
  while (game.world.player.grounded || game.world.tick < 5) game.tick();
  while (!game.world.player.grounded) game.tick();
  expect(game.status).toBe('playing');
};

describe('the title', () => {
  it('beats the first level by itself', () => {
    const { game, title, levels } = open();
    game.tick(winning(levels[0]!)!.length);
    expect([game.status, game.character.id, title.kind]).toEqual(['won', 'a', 'demo']);
  });

  it('gives the keys away at once, on the ground', () => {
    const { game, title } = open();
    landed(game);
    const { x } = game.world.player;
    game.held = { ...NONE, left: true };
    title.take();
    game.tick(1);
    expect(game.seen.at(-1)).toEqual({ ...NONE, left: true });
    game.tick(20);
    expect(game.world.player.x).toBeLessThan(x);
    expect([title.on, game.pilot]).toEqual([false, null]);
  });

  it('does not lose a press that is over before the next tick', () => {
    const { game, title } = open();
    landed(game);
    game.held = { ...NONE, jump: true };
    title.take();
    game.held = NONE;
    game.tick(3);
    expect(game.world.player.grounded).toBe(false);
    expect(game.world.player.vy).toBeLessThan(0);
  });

  it('lets somebody in mid-air land first, unless they steer', () => {
    for (const steer of [false, true]) {
      const { game, title } = open();
      while (game.world.player.grounded || game.world.tick < 5 || game.world.player.y > 180) game.tick();
      title.take();
      if (steer) game.held = { ...NONE, left: true };
      game.tick(1);
      expect(game.pilot === null).toBe(steer);
      if (steer) continue;
      while (!game.world.player.grounded && game.status === 'playing') game.tick();
      game.tick(2);
      expect([game.status, game.pilot]).toEqual(['playing', null]);
      expect(game.seen.at(-1)).toEqual(NONE);
    }
  });

  it('goes straight into the next level after a win', () => {
    const { game, title, levels } = open();
    game.tick(winning(levels[0]!)!.length);
    title.take();
    expect([title.index, game.level.mapId, game.status, game.character.id]).toEqual([1, levels[1]!.mapId, 'playing', 'b']);
    game.tick(4);
    expect(game.seen.at(-1)).toEqual(NONE);
  });

  it('stands still for whoever asked for less motion', () => {
    const { game, title } = open(true);
    expect(game.waiting).toBe('awake');
    game.tick(30);
    expect(game.world.tick).toBe(0);
    title.take();
    game.tick(2);
    expect(game.world.tick).toBe(2);
  });

  it('wakes up with the first key, which is a jump already', () => {
    const game = fakeGame(), title = new Title(game as unknown as Game);
    title.open({ kind: 'back', level: lessonLevels()[1]!, round: 7 });
    expect([title.kind, game.waiting]).toEqual(['back', 'asleep']);
    game.tick(100);
    game.held = { ...NONE, jump: true, right: true };
    title.take();
    game.held = { ...NONE, right: true };
    game.tick(4);
    expect(game.world.player.vy).toBeLessThan(0);
    expect(game.world.player.vx).toBeGreaterThan(0);
  });

  it('asks once before a run is left, but not in round 1', () => {
    const title = new Title(fakeGame() as unknown as Game), level = lessonLevels()[1]!;
    title.open({ kind: 'back', level, round: 7 });
    expect([title.leave(), title.leave()]).toEqual([false, true]);
    title.open({ kind: 'back', level, round: 7 });
    expect(title.leave()).toBe(false);
    title.open({ kind: 'back', level, round: 1 });
    expect(title.leave()).toBe(true);
  });
});
