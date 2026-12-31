import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level, SimEvent } from '../core/types';
import { makePiece } from '../pieces';
import type { Way } from '../generator';
import type { Game } from './game';
import type { Run } from './run';

let ready: ((level: Level) => void)[] = [], asked: { what: string; args: any[] }[] = [];
let failing = false;
const build = (what: string, args: any[]) => { asked.push({ what, args }); return failing ? Promise.reject(new Error('no')) : new Promise<Level>(done => ready.push(done)); };
vi.mock('../generator', async original => ({ ...await original<object>(), evolveAsync: vi.fn((...a) => build('evolve', a)), generateAsync: vi.fn((...a) => build('generate', a)), generateAhead: vi.fn((...a) => build('ahead', a)), evolveAhead: vi.fn((...a) => build('other', a)) }));
const { Flow } = await import('./flow');
const { newRun } = await import('./rounds');
const { forgetPrizes, prizeCount } = await import('./prizes');
const { stock } = await import('./stock');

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
  const start = () => {
    const game = fakeGame(), flow = new Flow(game as unknown as Game);
    flow.begin({ ...newRun(), lessons: [] });
    return { game, flow };
  };

  it('a plain death can be cut short with R', () => {
    const { game, flow } = start();
    game.die();
    flow.restart();
    expect(game.restarts).toBe(1);
  });

  it('R after a death does not throw away the help', async () => {
    const { game, flow } = start();
    for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
    // next to the help, the next map is being prepared
    expect(asked.map(a => a.what).sort()).toEqual(['ahead', 'evolve']);
    flow.restart();
    expect(game.status).toBe('dead');
    ready[asked.findIndex(a => a.what === 'evolve')]!(level(2));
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

  it('a level that cannot get any harder is tried once more, and then another one comes', async () => {
    const { game } = start(), evolved = () => asked.map((a, i) => a.what === 'evolve' ? i : -1).filter(i => i >= 0);
    game.win(null as unknown as Way);
    await vi.advanceTimersByTimeAsync(10);
    ready[evolved()[0]!]!(level(1));
    await vi.advanceTimersByTimeAsync(10);
    expect(evolved()).toHaveLength(2);
    ready[evolved()[1]!]!(level(1));
    await vi.advanceTimersByTimeAsync(10);
    const i = asked.findIndex(a => a.what !== 'evolve');
    expect(i).toBeGreaterThanOrEqual(0);
    ready[i]!(level(8));
    await vi.advanceTimersByTimeAsync(3000);
    expect(game.level.seed).toBe(8);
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
    ready[0]!({ ...level(1), difficulty: 0.3, pieces: [makePiece('hazard.spikes', 9, 5, 5)] });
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

  describe('a piece to win', () => {
    beforeEach(() => stock.nothing());
    const FAN = 'gadget.fan', spikes = (id: number): Level => ({ ...level(1), pieces: [makePiece('hazard.spikes', 1, id, 5)] });
    /** The level that was asked for last arrives, not the one that is only being prepared. */
    const built = (l: Level) => ready[asked.map(a => a.what === 'evolve' || a.what === 'generate').lastIndexOf(true)]!(l);
    const withIt = (won: number) => {
      const game = fakeGame(), kept: Run['piece'][] = [];
      const flow = new Flow(game as unknown as Game, () => {}, run => kept.push(run.piece));
      flow.begin({ ...newRun(), round: 9, best: 20, lessons: [], piece: { type: FAN, won } });
      return { game, flow, kept };
    };
    it('is yours after the fourth round, and then another map comes', async () => {
      const { game, flow, kept } = withIt(3);
      game.win({ path: [] });
      expect([stock.has(FAN), flow.loot.kept, kept.at(-1)]).toEqual([true, null, null]);
      expect(asked.map(a => a.what)).toEqual(['generate']);
    });
    it('comes along until then, on the same map, however long that takes', async () => {
      const { game, flow, kept } = withIt(1);
      for (const won of [2, 3]) {
        game.time += 200; // enough for the director to want another one
        game.win({ path: [] });
        expect([stock.has(FAN), flow.loot.kept, kept.at(-1)]).toEqual([false, { type: FAN, won }, { type: FAN, won }]);
        expect(asked.at(-1)!.what).toBe('evolve');
        built(spikes(won));
        await vi.advanceTimersByTimeAsync(1200);
      }
      game.win({ path: [] });
      expect([stock.has(FAN), asked.at(-1)!.what]).toEqual([true, 'generate']);
    });
    it('is won on a level that somebody has built in meanwhile, like on any other', () => {
      const { game, flow } = withIt(3);
      game.level = spikes(20); // without a word
      game.win({ path: [] });
      expect([stock.has(FAN), flow.rounds.round, asked.at(-1)!.what]).toEqual([true, 10, 'generate']);
    });
    it('keeps the level although nothing in it can be changed any more', async () => {
      const { game, flow } = withIt(1), now = game.level;
      game.win({ path: [] });
      for (let i = 0; i < 2; i++) { built(level(1)); await vi.advanceTimersByTimeAsync(1200); }
      expect(asked.map(a => a.what).filter(w => w === 'generate')).toEqual([]);
      expect([game.level.seed, game.level === now, flow.loot.kept?.won, flow.pending]).toEqual([1, true, 2, null]);
    });
    it('is lost by falling, starting again and leaving, and that is remembered', () => {
      for (const lose of ['die', 'restart', 'skip'] as const) {
        const { game, flow, kept } = withIt(3);
        if (lose === 'die') game.die(); else void flow[lose]();
        expect([lose, flow.loot.kept, kept.at(-1), stock.has(FAN)]).toEqual([lose, null, null, false]);
      }
    });
    it('and then nothing holds the map any more', () => {
      const { game, flow } = withIt(3);
      game.die();
      flow.restart();
      game.win({ path: [] });
      expect(asked.at(-1)!.what).toBe('evolve');
    });
    it('is lost by a fall that only leads back to the practice flag, too', () => {
      const { game, flow, kept } = withIt(3);
      Object.assign(game, { from: {}, practising: false });
      game.die();
      expect([flow.loot.kept, kept.at(-1), flow.rounds.round]).toEqual([null, null, 9]);
    });
    it('waits above the start when four rounds are left, and the map stays for those four', async () => {
      const game = fakeGame(), flow = new Flow(game as unknown as Game), seen: string[] = [];
      game.level = { ...level(1), start: { col: 4, row: 12 }, proof: [2, 60 * 8] }; // 8 seconds, so 20 for the player: 8 rounds
      flow.begin({ ...newRun(), lessons: [] });
      for (let round = 1; round <= 8; round++) {
        seen.push(`${flow.loot.state} ${flow.rounds.left}`);
        // jumped into it
        if (flow.loot.state === 'offered') Object.assign(flow.loot, { state: 'with' });
        game.time += round < 5 ? 20 : 70;
        game.win({ path: [] });
        if (round === 8) break;
        built({ ...game.level, pieces: [makePiece('hazard.spikes', 1, 20 + round, 5)] });
        await vi.advanceTimersByTimeAsync(2300);
      }
      expect(seen).toEqual(['none 8', 'none 7', 'none 6', 'none 5', 'offered 4', 'with 3', 'with 2', 'with 1']);
      // and now another map, which has been prepared meanwhile
      expect([stock.mine().length, flow.loot.here]).toEqual([3, false]);
      expect(asked.filter(a => a.what === 'evolve')).toHaveLength(7);
    });
    it('lets the map go when it is left behind', () => {
      const game = fakeGame(), flow = new Flow(game as unknown as Game);
      game.level = { ...level(1), start: { col: 4, row: 12 }, proof: [2, 60 * 16] }; // 40 seconds each: 4 rounds
      flow.begin({ ...newRun(), lessons: [] });
      expect([flow.loot.state, flow.rounds.left]).toEqual(['offered', 4]);
      game.time += 90; // that was a fight
      game.win({ path: [] });
      expect([flow.loot.state, asked.at(-1)!.what]).toEqual(['none', 'generate']);
    });
    it('is never there in a lesson', () => {
      const game = fakeGame(), flow = new Flow(game as unknown as Game);
      game.level = { ...level(1), mapId: 'lesson-jump', start: { col: 4, row: 12 }, proof: [2, 60 * 16] };
      flow.begin({ ...newRun(), lessons: [] });
      expect(flow.loot.here).toBe(false);
    });
  });

  it('counts a broken level when it is beaten, and wears its colours until then', async () => {
    forgetPrizes();
    const game = fakeGame() as ReturnType<typeof fakeGame> & { look?: string | null }, flow = new Flow(game as unknown as Game);
    flow.begin({ ...newRun(), lessons: [], twist: { kind: 'broken', look: 'pyramids' } });
    game.die();
    await vi.advanceTimersByTimeAsync(700);
    expect([game.look, flow.run.twist?.kind, prizeCount('broken')]).toEqual(['pyramids', 'broken', 0]);
    game.win({ path: [] });
    ready.at(-1)!({ ...level(1), pieces: [makePiece('hazard.spikes', 9, 5, 5)] });
    await vi.advanceTimersByTimeAsync(1200);
    expect([game.look, flow.run.twist, prizeCount('broken')]).toEqual([null, null, 1]);
  });

  describe('the choice of help', () => {
    const step = (id: number) => ({ ...makePiece('platform.plain', id, 9 + id, 9), origin: 'helper' as const }), saw = makePiece('hazard.spikes', 9, 5, 5);
    const answer = async (what: string, l: Level) => { ready[asked.map(a => a.what).lastIndexOf(what)]!(l); await vi.advanceTimersByTimeAsync(700); };
    /** Four deaths, and the help has come. */
    const stuck = async () => {
      forgetPrizes();
      const game = fakeGame(), flow = new Flow(game as unknown as Game);
      game.level = { ...level(1), pieces: [saw] };
      flow.begin({ ...newRun(), difficulty: 0.5, lessons: [] });
      for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
      await answer('evolve', { ...level(1), pieces: [saw, step(1)] });
      return { game, flow };
    };
    it('comes by itself, as always, and the other kind is prepared', async () => {
      const { game } = await stuck();
      expect(game.level.pieces.map(p => p.id)).toEqual([9, 1]);
      const other = asked.find(a => a.what === 'other')!;
      expect(other.args[0].pieces.map((p: { id: number }) => p.id)).toEqual([9]);
      expect(other.args[3]).toMatchObject({ help: 'less', deaths: [{ x: 50, y: 50 }, { x: 50, y: 50 }, { x: 50, y: 50 }, { x: 50, y: 50 }] });
    });
    it('one key brings the other help, then none, then the first again', async () => {
      const { game, flow } = await stuck(), eased = flow.rounds.difficulty, seen: unknown[] = [];
      await answer('other', { ...level(1), pieces: [] });
      for (let i = 0; i < 3; i++) { flow.choose(); seen.push([game.level.pieces.map(p => p.id), flow.rounds.difficulty]); }
      expect(eased).toBeLessThan(0.5);
      expect(seen).toEqual([[[], eased], [[9], 0.5], [[9, 1], eased]]);
    });
    it('no means no, and winning like that leaves a mark', async () => {
      const { game, flow } = await stuck();
      flow.choose();
      const before = asked.length;
      for (let i = 0; i < 8; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
      expect(asked.slice(before).filter(a => a.what === 'evolve')).toEqual([]);
      expect([game.level.pieces.map(p => p.id), flow.rounds.difficulty]).toEqual([[9], 0.5]);
      game.win({ path: [] });
      expect(prizeCount('stubborn')).toBe(1);
    });
    it('winning with help leaves none, and then there is nothing to choose any more', async () => {
      const { game, flow } = await stuck();
      game.win({ path: [] });
      await answer('evolve', level(1));
      const now = game.level;
      flow.choose();
      expect([prizeCount('stubborn'), game.level === now]).toEqual([0, true]);
    });
    it('is asked at the beginning of a try, and not while one practices', async () => {
      const game = Object.assign(fakeGame(), { world: { time: 0 }, paused: false, practising: false });
      const flow = new Flow(game as unknown as Game);
      game.level = { ...level(1), pieces: [saw] };
      flow.begin({ ...newRun(), difficulty: 0.5, lessons: [] });
      expect(flow.asks).toBe(false);
      for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
      await answer('evolve', { ...level(1), pieces: [saw, step(1)] });
      expect(flow.asks).toBe(true);
      game.practising = true; expect(flow.asks).toBe(false); game.practising = false;
      game.world.time = 3.1; expect(flow.asks).toBe(false);
    });
    describe('on the d-pad', () => {
      const asking = async (other = true) => {
        const game = Object.assign(fakeGame(), { world: { time: 0 }, paused: false, practising: false }), flow = new Flow(game as unknown as Game);
        game.level = { ...level(1), pieces: [saw] };
        flow.begin({ ...newRun(), difficulty: 0.5, lessons: [] });
        for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
        await answer('evolve', { ...level(1), pieces: [saw, step(1)] });
        if (other) await answer('other', { ...level(1), pieces: [] });
        return { game, flow, ids: () => game.level.pieces.map(p => p.id) };
      };
      it('yes keeps the help and ends the question, so the next press is about something else', async () => {
        const { flow, ids } = await asking();
        expect([flow.answer('yes'), ids(), flow.asks, flow.answer('other')]).toEqual([true, [9, 1], false, false]);
      });
      it('no takes it away, and yes brings it back', async () => {
        const { flow, ids } = await asking();
        expect([flow.answer('no'), ids()]).toEqual([true, [9]]);
        expect([flow.answer('no'), ids()], 'a second no changes nothing').toEqual([true, [9]]);
        expect([flow.answer('yes'), ids()]).toEqual([true, [9, 1]]);
      });
      it('down goes to the other help and back', async () => {
        const { flow, ids } = await asking();
        expect([flow.answer('other'), ids(), flow.answer('other'), ids()]).toEqual([true, [], true, [9, 1]]);
      });
      it('down does not cost the level when the other help is not ready yet', async () => {
        const { flow, ids } = await asking(false);
        expect([flow.answer('other'), ids()]).toEqual([true, [9, 1]]);
      });
      it('says nothing once the question is gone', async () => {
        const { game, flow, ids } = await asking();
        game.world.time = 3.1;
        expect([flow.answer('no'), flow.answer('other'), ids()]).toEqual([false, false, [9, 1]]);
      });
    });
    it('is not there in a lesson', async () => {
      const game = fakeGame(), flow = new Flow(game as unknown as Game), lesson = { ...level(1), mapId: 'lesson-jump' };
      game.level = lesson;
      flow.begin({ ...newRun(), lessons: [] });
      for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
      await answer('evolve', { ...lesson, pieces: [step(1)] });
      expect([game.level.pieces.length, asked.some(a => a.what === 'other')]).toEqual([1, false]);
    });
    it('can be made while the restart after a death is still due, and that one does not come on top', async () => {
      const { game, flow } = await stuck();
      game.die();
      flow.choose();
      const { restarts } = game;
      await vi.advanceTimersByTimeAsync(700);
      expect([game.restarts, game.status]).toEqual([restarts, 'playing']);
    });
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

describe('behind the title', () => {
  it('there is dust and there are sparks, but nothing counts', () => {
    const game = fakeGame(), flow = new Flow(game as unknown as Game), sparks = vi.spyOn(flow.effects, 'sim'), died = vi.spyOn(flow.rounds, 'died'), won = vi.spyOn(flow.rounds, 'won');
    game.die();
    expect(sparks).not.toHaveBeenCalled(); // another mode is on
    flow.demo = true;
    game.die(); game.win({ path: [] });
    expect(sparks).toHaveBeenCalledTimes(2);
    expect([died.mock.calls.length, won.mock.calls.length, flow.pending]).toEqual([0, 0, null]);
  });
});

describe('when another mode is played', () => {
  beforeEach(() => { ready = []; asked = []; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('there is no help to choose there', async () => {
    const game = fakeGame(), flow = new Flow(game as unknown as Game);
    flow.begin({ ...newRun(), difficulty: 0.5, lessons: [] });
    for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
    ready[asked.findIndex(a => a.what === 'evolve')]!({ ...level(1), pieces: [{ ...makePiece('platform.plain', 1, 9, 9), origin: 'helper' }] });
    await vi.advanceTimersByTimeAsync(700);
    const helped = game.level;
    flow.stop();
    game.level = level(5);
    flow.choose();
    expect([helped.pieces.length, game.level.seed, flow.asks]).toEqual([1, 5, false]);
  });
  it('nothing that was on its way arrives, and nothing counts, until it is back', async () => {
    const game = fakeGame() as ReturnType<typeof fakeGame> & { look?: string | null }, kept: number[] = [];
    const flow = new Flow(game as unknown as Game, () => {}, run => kept.push(run.round));
    flow.begin({ ...newRun(), round: 6, lessons: [], twist: { kind: 'broken', look: 'pyramids' } });
    void flow.skip();
    flow.stop();
    ready[0]!(level(7));
    await vi.advanceTimersByTimeAsync(700);
    expect([flow.pending, game.look]).toEqual([null, null]);
    game.setLevel(level(50));
    for (let i = 0; i < 5; i++) game.die();
    game.win({ path: [] });
    flow.choose();
    await vi.advanceTimersByTimeAsync(2000);
    expect([game.level.seed, asked.length, flow.rounds.round, flow.rounds.totalDeaths, kept]).toEqual([50, 1, 6, 0, [6]]);
    flow.begin({ ...newRun(), round: 6, lessons: [] });
    game.die();
    expect(flow.rounds.totalDeaths).toBe(1);
  });
});
