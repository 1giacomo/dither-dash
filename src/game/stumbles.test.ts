import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_H, STEP, TILE } from '../core/constants';
import type { CharacterDef, InputFrame, Level, Piece } from '../core/types';
import { onward } from '../generator';
import { makePiece } from '../pieces';
import { createWorld } from '../sim/world';
import { Flow } from './flow';
import { Game } from './game';
import { Practice } from './practice';
import { nextRun } from './run';
import { FALLS, READ, Stumbles } from './stumbles';

vi.mock('./screen', () => ({ Screen: class {} }));

/** Long ground on the left, with spikes at its end and the goal right behind the start: what matters here is where one falls. */
const ROW = 12, FLOOR = (ROW + 1) * TILE, SPOT = 14;
const floor = (id: number, col: number): Piece => ({ ...makePiece('block.wall', id, col, ROW + 1), id, cols: 1, rows: 1 });
const level = (): Level => ({
  mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 9, row: ROW }, goal: { col: 26, row: ROW },
  pieces: [...Array.from({ length: 20 }, (_, i) => floor(i + 1, 8 + i)), { ...makePiece('hazard.spikes', 50, 21, ROW), id: 50, cols: 1 }],
});
const none = (): InputFrame => ({ left: false, right: false, up: false, down: false, jump: false, run: false });
let input: InputFrame;

function start(o: { counts?: boolean; known?: boolean; onward?: (...a: Parameters<typeof onward>) => Promise<number | null> } = {}) {
  const canvas = { getContext: () => ({}), parentElement: { clientWidth: 1280, clientHeight: 720 }, style: {} } as unknown as HTMLCanvasElement;
  const game = new Game(canvas, {} as CharacterDef, () => input, level()), flow = new Flow(game), state = { counts: true, ...o }, said: string[] = [];
  flow.begin(nextRun(1));
  const flag = new Practice(game, () => flow.restart()), ask = vi.fn(o.onward ?? (async (...a: Parameters<typeof onward>) => onward(...a)));
  const onKnown = vi.fn(), stumbles = new Stumbles(game, { known: !!o.known, onKnown, counts: () => state.counts, onward: ask, say: text => said.push(text), onFlag: () => {} });
  const play = (ticks: number, over: Partial<InputFrame> = {}) => { input = { ...none(), ...over }; for (let t = 0; t < ticks; t++) game.stepOnce(); };
  /** From the start, or the flag, to the spikes, with a break on the way, and begin anew. */
  const fall = async () => {
    for (let t = 0; t < 400 && game.world.player.x < SPOT * TILE + TILE && game.status === 'playing'; t++) play(1, { right: true });
    play(60);
    for (let t = 0; t < 400 && game.status === 'playing'; t++) play(1, { right: true });
    expect(game.status).toBe('dead');
    await vi.advanceTimersByTimeAsync(700);
    expect(game.status).toBe('playing');
  };
  const falls = async (n: number) => { for (let i = 0; i < n; i++) await fall(); };
  const win = async () => { Object.assign(game.world.player, { x: 26 * TILE + 3, y: FLOOR - PLAYER_H, vx: 0, vy: 0 }); play(2); expect(game.status).toBe('won'); };
  return { game, flow, flag, ask, said, stumbles, onKnown, state, play, fall, falls, win };
}
const begins = createWorld(level()).player.x;

describe('somebody who keeps falling at the same place', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('devicePixelRatio', 1);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('begins at a flag from then on, right before that place', async () => {
    const { game, said, stumbles, falls } = start();
    await falls(FALLS - 1);
    expect([game.from, game.world.player.x, stumbles.here]).toEqual([null, begins, false]);
    await falls(1);
    expect(game).toMatchObject({ given: true, practising: true });
    expect(game.world.player.x).toBeGreaterThan((SPOT - 1) * TILE);
    expect(game.world.player.x).toBeLessThan(21 * TILE);
    expect([said, stumbles.here]).toEqual([['Practice from here'], true]);
    const { x } = game.world.player;
    await falls(2);
    expect([game.world.player.x, said.length]).toEqual([x, 1]);
  });
  it('has to make it once from there. That does not count, and the next try begins at the start', async () => {
    const { game, flow, said, falls, win } = start(), { round } = flow.rounds;
    await falls(FALLS);
    await win();
    await vi.advanceTimersByTimeAsync(1200);
    expect(said).toEqual(['Practice from here', 'You can do it']);
    expect(game).toMatchObject({ from: null, given: false, practising: false, status: 'playing' });
    expect([game.world.player.x, flow.rounds.round]).toEqual([begins, round]);
    await win();
    expect(flow.rounds.round).toBe(round + 1);
  });
  it('can say no to it', async () => {
    const { game, flag, stumbles, falls } = start();
    await falls(FALLS);
    flag.press();
    expect(game).toMatchObject({ from: null, given: false, practising: false });
    expect([game.world.player.x, stumbles.here]).toEqual([begins, false]);
  });
  it('gets it once, and never again: not on this level, not on another one, not on another visit', async () => {
    const { game, flag, ask, onKnown, falls } = start();
    expect(onKnown).not.toHaveBeenCalled();
    await falls(FALLS);
    flag.press();
    await falls(FALLS + 1);
    game.setLevel({ ...level(), seed: 2 });
    await falls(FALLS + 1);
    expect([game.from, ask.mock.calls.length, onKnown.mock.calls.length]).toEqual([null, 1, 1]);
    const later = start({ known: true });
    await later.falls(FALLS + 1);
    expect([later.game.from, later.ask.mock.calls.length, later.onKnown.mock.calls.length]).toEqual([null, 0, 0]);
  });
  it('is told the key at the next start, whether they have made it or said no, until they had time to read it', async () => {
    for (const end of ['won', 'no', 'another level']) {
      const { game, flag, stumbles, play, falls, win } = start();
      await falls(FALLS);
      play(5);
      expect(stumbles.tells, end).toBe(false);
      if (end === 'won') { await win(); expect(stumbles.tells).toBe(false); await vi.advanceTimersByTimeAsync(1200); }
      else if (end === 'no') flag.press();
      else game.setLevel({ ...level(), seed: 2 });
      play(60);
      expect(stumbles.tells, end).toBe(true);
      play(100, { right: true });
      expect(stumbles.tells, end).toBe(false);
      await falls(1);
      play(5);
      expect(stumbles.tells, `${end}: they were gone too soon`).toBe(true);
      play(READ / STEP);
      expect(stumbles.tells, end).toBe(false);
      await falls(1);
      play(5);
      expect(stumbles.tells, end).toBe(false);
    }
  });
  it('needs neither the flag nor the words when they have put one down themself', async () => {
    const { game, flag, ask, onKnown, stumbles, play, falls } = start();
    play(5);
    flag.press();
    play(1);
    flag.press();
    await falls(FALLS + 1);
    expect([game.from, ask.mock.calls.length, onKnown.mock.calls.length, stumbles.tells]).toEqual([null, 0, 1, false]);
    const moved = start();
    await moved.falls(FALLS);
    moved.play(20, { left: true });
    moved.play(20);
    moved.flag.press();
    expect(moved.game.given).toBe(false);
    moved.play(1);
    moved.flag.press();
    moved.play(5);
    expect([moved.game.from, moved.stumbles.tells]).toEqual([null, false]);
  });
  it('still gets help: these falls count, and help does not take the flag away', async () => {
    const { game, flow, falls } = start(), died = vi.spyOn(flow.rounds, 'died');
    await falls(FALLS + 2);
    expect(died).toHaveBeenCalledTimes(FALLS + 2);
    game.swap({ ...game.level, pieces: [...game.level.pieces, { ...makePiece('block.single', 60, 24, 4), id: 60 }] });
    flow.restart();
    expect(game).toMatchObject({ given: true, practising: true });
  });
  it('keeps the flag they have put down themself, and its falls stay practice', async () => {
    const { game, flag, flow, play, falls } = start(), died = vi.spyOn(flow.rounds, 'died');
    play(5);
    flag.press();
    const { from } = game;
    await falls(FALLS + 1);
    expect([game.from === from, game.given, died.mock.calls.length]).toEqual([true, false, 0]);
  });
  it('gets none where there is no way on, where falls do not count, or close to the start', async () => {
    for (const o of [{ onward: async () => null }, { counts: false }, { onward: () => Promise.reject(new Error('No worker')) }]) {
      const { game, said, falls } = start(o);
      await falls(FALLS + 1);
      expect([game.from, said]).toEqual([null, []]);
    }
    const near = start();
    near.game.setLevel({ ...level(), start: { col: 18, row: ROW } });
    await near.falls(FALLS + 1);
    expect([near.game.from, near.ask.mock.calls.length]).toEqual([null, 0]);
  });
  it('is not surprised by an answer that comes too late', async () => {
    let answer: (tick: number | null) => void = () => {};
    const { game, ask, falls } = start({ onward: () => new Promise(done => { answer = done; }) });
    await falls(FALLS + 1);
    expect(ask, 'one question at a time').toHaveBeenCalledTimes(1);
    const [, , ticks] = ask.mock.calls[0]!;
    game.setLevel({ ...level(), seed: 2 });
    answer(ticks[0]!);
    await vi.advanceTimersByTimeAsync(10);
    expect(game.from).toBeNull();
    await falls(FALLS);
    const before = game.world.player.x;
    answer(ask.mock.calls[1]![2][0]!);
    await vi.advanceTimersByTimeAsync(10);
    expect([game.given, game.practising, game.world.player.x], 'this try began at the start, and goes on').toEqual([true, false, before]);
  });
});
