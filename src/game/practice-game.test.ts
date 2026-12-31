import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_H, TILE } from '../core/constants';
import type { CharacterDef, InputFrame, Level, Piece } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { Flow } from './flow';
import { Game } from './game';
import { Practice } from './practice';
import { nextRun } from './run';
import { stock } from './stock';

vi.mock('./screen', () => ({ Screen: class {} }));

/** The lower step of the ground on the left of First light, up to column 7. */
const GROUND = mapById('first-light').starts[1]!.row + 1;
/** The real game, the real mode and the flag together. Only the browser is missing. */
const level = (): Level => ({
  mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 3, row: GROUND - 1 }, goal: { col: 6, row: GROUND - 1 },
  pieces: [{ ...makePiece('hazard.spikes', 1, 7, GROUND - 1), id: 1 } as Piece],
});
let input: InputFrame;
const none = (): InputFrame => ({ left: false, right: false, up: false, down: false, jump: false, run: false });

function start() {
  const canvas = { getContext: () => ({}), parentElement: { clientWidth: 1280, clientHeight: 720 }, style: {} } as unknown as HTMLCanvasElement;
  const game = new Game(canvas, {} as CharacterDef, () => input, level()), flow = new Flow(game);
  flow.begin(nextRun(1));
  const flag = new Practice(game, () => flow.restart());
  const play = (ticks: number, over: Partial<InputFrame> = {}) => { input = { ...none(), ...over }; for (let t = 0; t < ticks; t++) game.stepOnce(); };
  const put = (col: number) => Object.assign(game.world.player, { x: col * TILE + 3, y: GROUND * TILE - PLAYER_H, vx: 0, vy: 0 });
  play(5);
  return { game, flow, flag, play, put, win: () => { put(6); play(2); }, fall: () => { put(7); play(2); } };
}

describe('practicing in a real game', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('addEventListener', () => {});
    vi.stubGlobal('devicePixelRatio', 1);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('falls lead back to the flag, and the engine never hears of them', async () => {
    const { game, flow, flag, play, fall } = start(), died = vi.spyOn(flow.rounds, 'died');
    play(12, { right: true });
    const { x } = game.world.player;
    flag.press();
    for (let i = 0; i < 6; i++) {
      fall();
      expect(game.status).toBe('dead');
      await vi.advanceTimersByTimeAsync(700);
      expect(game).toMatchObject({ status: 'playing', practising: true });
      expect(game.world.player.x).toBe(x);
    }
    expect(died).not.toHaveBeenCalled();
    expect(flow.pending).toBeNull();
  });
  it('a win from the flag is no round and no habit, and it goes on at the flag', async () => {
    const { game, flow, flag, play, win } = start(), won = vi.spyOn(flow.rounds, 'won');
    play(12, { right: true });
    const { x } = game.world.player, { round } = flow.rounds;
    flag.press();
    flow.restart();
    win();
    expect(game.status).toBe('won');
    expect(game.way).toBeNull();
    await vi.advanceTimersByTimeAsync(1200);
    expect(won).not.toHaveBeenCalled();
    expect(flow.rounds.round).toBe(round);
    expect(game).toMatchObject({ status: 'playing', practising: true });
    expect(game.world.player.x).toBe(x);
  });
  it('from the flag there is no lesson done, no record, no piece and none of its rounds', async () => {
    const { game, flow, flag, play, win } = start(), won = vi.spyOn(flow.rounds, 'won'), learned = vi.spyOn(flow.rounds, 'learned');
    stock.nothing();
    game.setLevel({ ...level(), mapId: 'lesson-jump' });
    flow.begin({ ...nextRun(1), piece: { type: 'gadget.fan', won: 3 }, lessons: ['wall'] });
    play(12, { right: true });
    flag.press();
    flow.restart();
    expect(flow.loot.kept).toBeNull(); // no way out of a fall
    flow.loot.state = 'offered';
    const taken = vi.spyOn(flow.loot, 'won');
    win();
    await vi.advanceTimersByTimeAsync(1200);
    expect([won, learned, taken].map(f => f.mock.calls.length)).toEqual([0, 0, 0]);
    expect(flow.rounds.standing).toMatchObject({ round: 1, best: 1, record: false });
    expect([flow.run.lessons, game.level.mapId, stock.has('gadget.fan')]).toEqual([['wall'], 'lesson-jump', false]);
  });
  it('a run that began at the start counts, also with a flag on the way', () => {
    const { game, flow, flag, play, win } = start(), won = vi.spyOn(flow.rounds, 'won');
    play(12, { right: true });
    flag.press();
    win();
    expect(won).toHaveBeenCalledOnce();
    expect(game.way).not.toBeNull();
  });
  it('and so does the next one after the flag was taken away', () => {
    const { game, flow, flag, play, win } = start(), won = vi.spyOn(flow.rounds, 'won'), first = game.world.player.x;
    play(12, { right: true });
    flag.press();
    flow.restart();
    play(3);
    flag.press();
    expect(game).toMatchObject({ from: null, practising: false });
    expect(game.world.player.x).toBe(first);
    play(5);
    win();
    expect(won).toHaveBeenCalledOnce();
  });
  it('another level, or debug mode, takes the flag away', () => {
    const { game, flag, play } = start();
    flag.press();
    game.setLevel(level());
    expect(game).toMatchObject({ from: null, practising: false });
    play(5); flag.press(); game.restart();
    expect(game.practising).toBe(true);
    game.mode = 'edit';
    expect(game).toMatchObject({ from: null, practising: false });
  });
});
