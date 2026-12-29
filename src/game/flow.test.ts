import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level, SimEvent } from '../core/types';
import type { Game } from './game';

let ready: ((level: Level) => void)[] = [];
const build = () => new Promise<Level>(done => ready.push(done));
vi.mock('../generator', () => ({ evolveAsync: vi.fn(() => build()), generateAsync: vi.fn(() => build()) }));
const { Flow } = await import('./flow');

const level = (seed: number): Level =>
  ({ mapId: 'first-light', seed, difficulty: 0.2, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces: [] });

/** What Flow needs of the game, without a screen. */
function fakeGame() {
  const listeners: Record<string, (value: unknown) => void> = {};
  const game = {
    level: level(1), mode: 'play', status: 'playing', time: 0, character: {}, restarts: 0,
    overlay: () => {},
    on: (type: string, f: (value: unknown) => void) => { listeners[type] = f; },
    setLevel(l: Level) { game.level = l; game.status = 'playing'; listeners.level!(l); },
    restart() { game.restarts++; game.status = 'playing'; },
    die() { game.status = 'dead'; listeners.sim!([{ type: 'die', cause: 'hazard', x: 50, y: 50 }] satisfies SimEvent[]); },
  };
  return game;
}

describe('the next level', () => {
  beforeEach(() => { ready = []; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const start = () => { const game = fakeGame(); return { game, flow: new Flow(game as unknown as Game) }; };

  it('a plain death can be cut short with R', () => {
    const { game, flow } = start();
    game.die();
    flow.restart();
    expect(game.restarts).toBe(1);
  });

  it('R after a death does not throw away the help', async () => {
    const { game, flow } = start();
    for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
    expect(ready).toHaveLength(1);
    flow.restart();
    expect(game.status).toBe('dead');
    ready[0]!(level(2));
    await vi.advanceTimersByTimeAsync(700);
    expect(game.level.seed).toBe(2);
    expect(flow.pending).toBeNull();
  });

  it('dying while a new scenario is being built does not cancel it', async () => {
    const { game, flow } = start();
    void flow.skip();
    game.die();
    await vi.advanceTimersByTimeAsync(700);
    ready[0]!(level(3));
    await vi.advanceTimersByTimeAsync(10);
    expect(game.level.seed).toBe(3);
  });

  it('only the newest of two levels arrives, and pending waits for it', async () => {
    const { game, flow } = start();
    void flow.skip();
    void flow.skip();
    ready[0]!(level(4));
    await vi.advanceTimersByTimeAsync(10);
    expect(game.level.seed).toBe(1);
    expect(flow.pending).not.toBeNull();
    ready[1]!(level(5));
    await vi.advanceTimersByTimeAsync(10);
    expect(game.level.seed).toBe(5);
    expect(flow.pending).toBeNull();
  });
});
