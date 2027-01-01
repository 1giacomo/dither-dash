import { describe, expect, it } from 'vitest';
import { PLAYER_H, TILE } from '../core/constants';
import type { InputFrame, Level, Piece, World } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { Gone, landsOn, swapLevel } from './swap';
import { cloneWorld, createWorld, stepWorld } from './world';

const GROUND = mapById('first-light').starts[1]!.row + 1;
const level = (...pieces: Piece[]): Level => ({ mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 3, row: GROUND - 1 }, goal: { col: 40, row: 3 }, pieces });
const none: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
const run = (w: World, ticks: number, over: Partial<InputFrame> = {}) => { for (let i = 0; i < ticks; i++) stepWorld(w, { ...none, ...over }); return w; };

const moving = makePiece('platform.moving', 1, 20, 6), crumble = makePiece('platform.crumble', 2, 25, 6), block = makePiece('block.single', 3, 3, GROUND - 4);
/** The player stands on this. */
const onto = (w: World, p: Piece) => { Object.assign(w.player, { x: p.col * TILE + 3, y: p.row * TILE - PLAYER_H, vx: 0, vy: 0 }); return run(w, 3); };

describe('another version of the level in the middle of a run', () => {
  it('leaves the player, the clock and all other pieces as they are', () => {
    const w = run(createWorld(level(moving, crumble)), 90, { right: true });
    Object.assign(w.player, { power: 2, powerLeft: 3, powerFull: 5 });
    w.god = true;
    const before = cloneWorld(w), { player } = w;
    swapLevel(w, level(moving, crumble, block));
    expect(w.player).toBe(player); // whoever watches must not take it for another try
    expect(w.player).toEqual({ ...before.player, jumping: false });
    expect([w.time, w.tick, w.god, w.base]).toEqual([before.time, before.tick, true, before.base]);
    expect(w.pieces.map(rt => rt.state)).toEqual([before.pieces[0]!.state, before.pieces[1]!.state, {}]);
    expect([w.level.pieces.length, w.pieces.length]).toEqual([3, 3]);
  });
  it('goes on just as it would have, where nothing new is in the way', () => {
    const w = run(createWorld(level(moving, crumble)), 40, { right: true }), other = cloneWorld(w);
    swapLevel(w, level(moving, crumble, { ...block, col: 45, row: 2 }));
    run(w, 60, { right: true }); run(other, 60, { right: true });
    expect(w.player).toEqual(other.player);
    expect(w.pieces[0]!.state).toEqual(other.pieces[0]!.state);
  });
  it('knows a piece by what it is, not by its number', () => {
    const w = run(createWorld(level(moving, crumble)), 30), { t } = w.pieces[0]!.state;
    swapLevel(w, level({ ...crumble, id: 1 }, { ...moving, id: 7 }));
    expect(w.pieces.map(rt => rt.state)).toEqual([{ phase: 0, t: 0 }, { t }]);
    swapLevel(w, level({ ...moving, id: 7, col: 21 }));
    expect(w.pieces[0]!.state).toEqual({ t: 0 }); // it stands elsewhere, so it is another one
  });
  it('still knows what the player stands on, under its new number', () => {
    const w = onto(createWorld(level(block)), block);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: 3 });
    swapLevel(w, level({ ...moving, id: 3 }, { ...block, id: 8 }));
    expect(w.player.groundPiece).toBe(8);
    expect(run(w, 5).player).toMatchObject({ grounded: true, groundPiece: 8, y: block.row * TILE - PLAYER_H });
  });
  it('lets the player fall when that is gone, also when something else has its number now', () => {
    const w = onto(createWorld(level(block)), block);
    swapLevel(w, level({ ...moving, id: 3 }));
    expect(w.player).toMatchObject({ groundPiece: -1, groundPart: 0 });
    expect(run(w, 5).player.y).toBeGreaterThan(block.row * TILE - PLAYER_H);
  });
  it('puts the player back onto what comes back at once', () => {
    const w = run(createWorld(level(moving)), 70), at = moving, gone = new Gone(), c = w.pieces[0]!.def.colliders(w.pieces[0]!)[0]!;
    Object.assign(w.player, { x: c.x + 5, y: c.y - PLAYER_H, vx: 0, vy: 0 });
    run(w, 3);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: 1 });
    const other = cloneWorld(w);
    swapLevel(w, level(), gone); swapLevel(w, level({ ...at, id: 6 }), gone);
    expect(w.player.groundPiece).toBe(6);
    run(w, 40); run(other, 40);
    expect([w.player.x, w.player.y, w.player.grounded]).toEqual([other.player.x, other.player.y, true]);
  });
  it('leaves whoever stands on the map itself there', () => {
    const w = run(createWorld(level(moving)), 5);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: 0 });
    swapLevel(w, level());
    expect(run(w, 5).player).toMatchObject({ grounded: true, groundPiece: 0 });
  });
  it('does not cut a jump short', () => {
    const high = (swaps: boolean) => {
      const w = run(createWorld(level()), 5);
      run(w, 4, { jump: true });
      expect(w.player.jumping).toBe(true);
      if (swaps) swapLevel(w, level({ ...block, col: 45, row: 2 }));
      let top = w.player.y;
      for (let i = 0; i < 80; i++) top = Math.min(top, run(w, 1).player.y); // the thumb let go
      return top;
    };
    expect(high(true)).toBeLessThan(high(false));
  });
});

describe('something new', () => {
  const { player } = run(createWorld(level()), 5), here = (type: string): Piece => makePiece(type, 9, 3, GROUND - 1);
  it('must not appear on top of the player', () => {
    expect([landsOn(player, [here('block.single')]), landsOn(player, [here('hazard.spikes')])]).toEqual([true, true]);
    expect([landsOn(player, []), landsOn(player, [{ ...here('block.single'), col: 6 }])]).toEqual([false, false]);
  });
  it('may when one can pass through it', () => expect(landsOn(player, [here('platform.plain')])).toBe(false));
});
