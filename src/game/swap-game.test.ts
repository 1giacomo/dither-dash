import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_H, TILE } from '../core/constants';
import type { CharacterDef, InputFrame, Level, Piece } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { Game } from './game';
import { Practice } from './practice';

vi.mock('./screen', () => ({ Screen: class {} }));

/** The real game, only the browser is missing. */
const GROUND = mapById('first-light').starts[1]!.row + 1;
const level = (...pieces: Piece[]): Level => ({ mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 3, row: GROUND - 1 }, goal: { col: 40, row: 3 }, pieces });
const block = makePiece('block.single', 1, 3, GROUND - 4), far = makePiece('platform.moving', 2, 30, 5);
const none: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

function start(first: Level) {
  let input = none;
  const game = new Game({} as HTMLCanvasElement, {} as CharacterDef, () => input, first), heard: string[] = [];
  for (const type of ['level', 'status', 'mode'] as const) game.on(type, () => heard.push(type));
  const play = (ticks: number, over: Partial<InputFrame> = {}) => { input = { ...none, ...over }; for (let t = 0; t < ticks; t++) game.stepOnce(); };
  return { game, heard, play, flag: new Practice(game, () => game.restart()) };
}

describe('changing the level in the middle of a run', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', () => 0);
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('goes on with the run, and tells nobody to begin anew', () => {
    const { game, heard, play } = start(level(far)), { world } = game;
    play(40, { right: true });
    const { x, vx } = world.player, { tick, time } = world, next = level(far, block);
    game.swap(next);
    expect([game.level, game.world, game.world.level]).toEqual([next, world, next]);
    expect(game.world).toBe(world);
    expect([world.player.x, world.player.vx, world.tick, world.time, game.status, heard]).toEqual([x, vx, tick, time, 'playing', []]);
    expect(world.pieces[0]!.state.t).toBeGreaterThan(0);
    play(1, { right: true });
    expect(world.player.x).toBeGreaterThan(x);
  });
  it('has no way and no tape until the next restart, and that begins in the new level', () => {
    const { game, play } = start(level(far));
    play(5);
    expect([game.way, game.tape].includes(null)).toBe(false);
    const next = level(far, block);
    game.swap(next); play(5);
    expect([game.way, game.tape]).toEqual([null, null]);
    game.restart(); play(5);
    expect([game.way, game.tape].includes(null)).toBe(false);
    expect([game.world.level, game.world.pieces.length, game.world.tick]).toEqual([next, 2, 5]);
  });
  it('keeps the practice flag, and R leads back to it in the new level', () => {
    const { game, play, flag } = start(level(far));
    play(12, { right: true }); play(20);
    flag.press();
    const { x } = game.from!.player;
    play(20, { right: true });
    game.swap(level(far, block));
    game.restart();
    expect([game.practising, game.world.player.x, game.world.pieces.length]).toEqual([true, x, 2]);
  });
  it('takes the flag away when nobody can stand there any more', () => {
    const { game, play, flag } = start(level(block));
    Object.assign(game.world.player, { x: block.col * TILE + 3, y: block.row * TILE - PLAYER_H, vx: 0, vy: 0 });
    play(5); flag.press();
    expect(game.from).not.toBeNull();
    game.swap(level());
    expect(game.from).toBeNull();
  });
  it('the flag is back when what it stood on is, but not once the run has gone on', () => {
    const { game, play, flag } = start(level(block));
    Object.assign(game.world.player, { x: block.col * TILE + 3, y: block.row * TILE - PLAYER_H, vx: 0, vy: 0 });
    play(5); flag.press();
    const { x, y } = game.from!.player;
    game.swap(level()); game.swap(level(far)); game.swap(level(block));
    expect(game.from!.player).toMatchObject({ x, y });
    game.swap(level()); play(1); game.swap(level(block));
    expect(game.from).toBeNull();
  });
  it('a piece that is taken up and put back goes on from where it was, unless the run has gone on', () => {
    const { game, play } = start(level(far));
    play(50);
    const { t } = game.world.pieces[0]!.state;
    game.swap(level()); game.swap(level(far));
    expect(game.world.pieces[0]!.state.t).toBe(t);
    game.swap(level()); play(1); game.swap(level(far));
    expect(game.world.pieces[0]!.state.t).toBe(0);
  });
  it('a jump that was held when building began leaves no tape: the second press would be missing in it', () => {
    const { game, play } = start(level(far));
    play(5); play(10, { jump: true });
    game.freshKeys(); play(5, { jump: true });
    expect([game.way, game.tape]).toEqual([null, null]);
    game.restart(); play(5); game.freshKeys(); play(5, { jump: true });
    expect(game.tape).not.toBeNull();
  });
});
