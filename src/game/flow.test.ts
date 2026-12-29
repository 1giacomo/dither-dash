import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level, SimEvent } from '../core/types';
import type { Way } from '../generator';
import type { Game } from './game';

let ready: ((level: Level) => void)[] = [], asked: { what: string; args: any[] }[] = [];
let failing = false;
const build = (what: string, args: any[]) => { asked.push({ what, args }); return failing ? Promise.reject(new Error('no')) : new Promise<Level>(done => ready.push(done)); };
vi.mock('../generator', () => ({ evolveAsync: vi.fn((...a) => build('evolve', a)), generateAsync: vi.fn((...a) => build('generate', a)), generateAhead: vi.fn((...a) => build('ahead', a)) }));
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
    way: null as Way | null,
    win(way: Way) { game.way = way; game.status = 'won'; listeners.sim!([{ type: 'finish', x: 400, y: 50 }] satisfies SimEvent[]); },
    die() { game.status = 'dead'; listeners.sim!([{ type: 'die', cause: 'hazard', x: 50, y: 50 }] satisfies SimEvent[]); },
  };
  return game;
}

describe('the next level', () => {
  beforeEach(() => { ready = []; asked = []; vi.useFakeTimers(); });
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

  it('closes a way that is taken for the second time', async () => {
    const { game } = start(), way: Way = { path: Array.from({ length: 90 }, (_, i) => ({ x: 20 + i * 4, y: 100 })) };
    game.win(way);
    expect(asked[0]!.args[3].close).toBeUndefined();
    ready[0]!({ ...level(1), difficulty: 0.3 });
    await vi.advanceTimersByTimeAsync(1200);
    game.win(way);
    expect(asked[1]!.what).toBe('evolve');
    expect(asked[1]!.args[3].close).toBe(way);
  });

  it('prepares another map while the player is busy, and uses it', async () => {
    const { game, flow } = start();
    void flow.skip();
    ready[0]!(level(4));
    await vi.advanceTimersByTimeAsync(10);
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(asked.map(a => a.what)).toEqual(['generate', 'ahead']);
    ready[1]!(level(9));
    void flow.skip();
    await vi.advanceTimersByTimeAsync(10);
    expect(game.level.seed).toBe(9);
    expect(asked).toHaveLength(2);
  });

  it('builds the map after all when preparing it failed', async () => {
    const { game, flow } = start();
    void flow.skip();
    ready[0]!(level(4));
    await vi.advanceTimersByTimeAsync(10);
    failing = true;
    await vi.advanceTimersByTimeAsync(2000);
    failing = false;
    void flow.skip();
    await vi.advanceTimersByTimeAsync(10);
    expect(asked.map(a => a.what)).toEqual(['generate', 'ahead', 'generate']);
    ready[1]!(level(7));
    await vi.advanceTimersByTimeAsync(10);
    expect(game.level.seed).toBe(7);
  });
});

describe('when another mode is played', () => {
  beforeEach(() => { ready = []; asked = []; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('nothing that was on its way arrives, and nothing counts, until it is back', async () => {
    const game = fakeGame(), flow = new Flow(game as unknown as Game);
    void flow.skip();
    flow.leave();
    ready[0]!(level(7));
    await vi.advanceTimersByTimeAsync(700);
    expect(flow.pending).toBeNull();
    game.setLevel(level(50));
    for (let i = 0; i < 5; i++) game.die();
    game.win({ path: [] });
    await vi.advanceTimersByTimeAsync(2000);
    expect([game.level.seed, asked.length, flow.rounds.round, flow.rounds.totalDeaths]).toEqual([50, 1, 1, 0]);
    flow.enter();
    ready[1]!(level(8));
    await vi.advanceTimersByTimeAsync(700);
    expect(game.level.seed).toBe(8);
  });
});
