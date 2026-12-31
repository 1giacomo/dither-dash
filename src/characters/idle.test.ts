import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHARACTERS, CREATURES } from '.';
import type { InputFrame, Level, Piece, PlayerState, World } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { createPlayer, createWorld, stepWorld } from '../sim/world';
import { act, attentive, doing, idleKeys, moodIn, notice, rest } from './idle';

let now = 1000;
beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => now); rest(); });
afterEach(() => { rest(); vi.restoreAllMocks(); });

const NONE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** Everything a character paints, as text. */
const painted = (player: PlayerState, id = 0, time = 1.3, calm = false): string => {
  const calls: string[] = [], g = { fillStyle: '', fillRect: (...a: number[]) => { calls.push(`${g.fillStyle} ${a}`); } };
  CHARACTERS[id]!.draw(g as never, player, { time, calm });
  return calls.join();
};
const standing = (over: Partial<PlayerState> = {}): PlayerState => ({ ...createPlayer({ x: 50, y: 50 }), grounded: true, ...over });
/** Rows count from here: the top of the ground is at 13. */
const TOP = mapById('first-light').starts[0]!.row - 12;
const at = (type: string, col: number, row: number): Piece => makePiece(type, 1, col, row + TOP);
/** On the ground on the left of First light, for a moment. */
function world(...pieces: Piece[]): World {
  const w = createWorld({ mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 2, row: 12 + TOP }, goal: { col: 30, row: 12 + TOP }, pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })) } satisfies Level);
  for (let t = 0; t < 5; t++) stepWorld(w, NONE);
  expect(w.player.grounded).toBe(true);
  return w;
}

describe('the keys', () => {
  let press: (e: object) => void = () => {};
  idleKeys({ addEventListener: (_: string, fn: unknown) => { press = fn as typeof press; } } as never);
  const key = (code: string, more: object = {}) => { press({ code, target: null, ...more }); return doing.dance ? 'dance' : doing.gesture ? 'gesture' : ''; };

  it('F starts the dance and ends it', () => { expect([key('KeyF'), key('KeyF'), key('KeyF')]).toEqual(['dance', '', 'dance']); });
  it('G is a gesture, another one each time, also out of a dance', () => {
    key('KeyF');
    expect(key('KeyG')).toBe('gesture');
    const first = doing.gesture;
    expect(key('KeyG')).toBe('gesture');
    expect(doing.gesture).toBe(first + 1);
    expect(key('KeyF')).toBe('dance');
  });
  it('any other key ends both, and never starts one', () => {
    for (const start of ['KeyF', 'KeyG']) { key(start); expect([key('KeyD'), key('Space')]).toEqual(['', '']); }
  });
  it('holding it down counts once', () => { key('KeyF'); expect(key('KeyF', { repeat: true })).toBe('dance'); });
  it('leaves shortcuts and typing alone', () => {
    for (const more of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { target: { matches: () => true } }, { target: { isContentEditable: true } }]) for (const code of ['KeyF', 'KeyG']) expect(key(code, more)).toBe('');
  });
});

describe('control comes first', () => {
  it('passes the keys on untouched, and any of them ends it in the same tick', () => {
    for (const what of ['dance', 'gesture'] as const) for (const k of Object.keys(NONE) as (keyof InputFrame)[]) {
      let input = NONE;
      const read = attentive(() => input);
      act(what);
      expect(read()).toBe(NONE);
      expect(doing.dance || doing.gesture > 0).toBe(true);
      input = { ...NONE, [k]: true };
      expect(read()).toBe(input);
      expect([doing.dance, doing.gesture]).toEqual([false, 0]);
    }
  });
  it('whoever moves looks exactly as always, from the first tick on', () => {
    const w = world(), plain = world();
    for (const what of ['dance', 'gesture'] as const) for (const input of [{ ...NONE, right: true }, { ...NONE, jump: true }]) {
      act(what); // and nobody ends it: the picture alone has to get it right
      now += 300;
      stepWorld(w, input);
      const during = painted(w.player);
      rest();
      expect(during).toBe(painted(w.player));
      stepWorld(plain, input);
      expect(w.player).toEqual(plain.player);
      for (let t = 0; t < 90; t++) { stepWorld(w, NONE); stepWorld(plain, NONE); }
    }
  });
  it('everybody who stands still does it, and nobody’s state is touched', () => {
    for (const what of ['dance', 'gesture'] as const) CREATURES.forEach((c, i) => {
      const p = standing(), copy = structuredClone(p), before = painted(p, i);
      act(what);
      now += 900;
      expect(painted(p, i), c.name).not.toBe(before);
      expect(p).toEqual(copy);
      rest();
      expect(painted(p, i)).toBe(before);
    });
  });
});

describe('by themselves', () => {
  it('look at the nearest blade, wherever it is right now', () => {
    const near = world(at('hazard.saw', 5, 11)), far = world(at('hazard.saw', 20, 6));
    expect(moodIn(near, 0.2, false).look).toBeNull();
    expect(moodIn(near, 1, false).look!.x).toBeGreaterThan(20);
    expect(moodIn(far, 1, false).look).toBeNull();
    const between = world(at('hazard.saw', 5, 11), at('hazard.saw', 0, 11));
    expect(moodIn(between, 1, false).look!.x).toBeLessThan(0);
  });
  it('turn their head to it, and only in the game', () => {
    const w = world(at('hazard.saw', 5, 11)), empty = world(), portrait = structuredClone(w.player);
    const look = (who: World) => { notice(who); return painted(who.player); };
    rest(); now += 1000;
    const seen = look(w), usual = look(empty);
    expect(seen).not.toBe(usual);
    expect(look({ ...w, player: Object.assign(w.player, { facing: -1 }) })).not.toBe(seen);
    notice(w);
    expect(painted(portrait), 'a portrait in the menu').toBe(usual);
  });
  it('shiver in the snow, in between', () => {
    const w = world(), when = Array.from({ length: 80 }, (_, i) => moodIn(w, i / 10, true).shiver);
    expect(when.indexOf(true)).toBe(20);
    expect(when.filter(Boolean).length).toBeLessThan(30);
    expect(Array.from({ length: 80 }, (_, i) => moodIn(w, i / 10, false).shiver)).not.toContain(true);
  });
  it('yawn after a while, now and then, and sit down in the end', () => {
    const w = world(), names = Array.from({ length: 40 }, (_, i) => moodIn(w, i + 0.5, false).gesture?.name ?? '');
    expect(names.indexOf('yawn')).toBe(9);
    expect(names.filter(n => n === 'yawn').length).toBeLessThan(8);
    expect(names.indexOf('sit')).toBe(32);
    expect(names.slice(33).every(n => n === 'sit')).toBe(true);
  });
  it('a key starts the wait all over again', () => {
    const w = world(at('hazard.saw', 5, 11)), read = attentive(() => ({ ...NONE, run: true }));
    notice(w);
    rest(); now += 1000;
    const seen = painted(w.player);
    read();
    expect(painted(w.player)).not.toBe(seen);
  });
});
