import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level, SimEvent, View } from '../core/types';
import { makePiece } from '../pieces';
import type { Way } from '../generator';
import type { Game } from './game';
import type { Run } from './run';

let ready: ((level: Level) => void)[] = [], asked: { what: string; args: any[] }[] = [];
let failing = false;
const build = (what: string, args: any[]) => { asked.push({ what, args }); return new Promise<Level>((done, fail) => { ready.push(done); if (failing) fail(new Error('no')); }); };
vi.mock('../generator', async original => ({ ...await original<object>(), evolveAsync: vi.fn((...a) => build('evolve', a)), generateAsync: vi.fn((...a) => build('generate', a)), generateAhead: vi.fn((...a) => build('ahead', a)), evolveAhead: vi.fn((...a) => build('more', a)), solveAhead: vi.fn((...a) => build('solve', a)) }));
vi.mock('./dark', () => ({ drawDark: vi.fn() }));
const { Flow } = await import('./flow');
const { drawDark } = await import('./dark');
const { lessonLevels } = await import('./ready');
const { newRun } = await import('./rounds');
const { forgetPrizes, prizeCount } = await import('./prizes');
const { stock } = await import('./stock');

const level = (seed: number): Level =>
  ({ mapId: 'first-light', seed, difficulty: 0.2, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces: [] });

/** The newest level that was asked for like this is there. */
const answer = async (what: string, l: Level) => { ready[asked.map(a => a.what).lastIndexOf(what)]!(l); await vi.advanceTimersByTimeAsync(10); };
const count = (what: string) => asked.filter(a => a.what === what).length;

/** What Flow needs of the game, without a screen. */
function fakeGame() {
  const listeners: Record<string, (value: unknown) => void> = {};
  const game = {
    level: level(1), mode: 'play', status: 'playing', time: 0, character: {}, restarts: 0, swaps: 0,
    world: { player: { x: 300, y: 50 } },
    overlay: () => {},
    on: (type: string, f: (value: unknown) => void) => { listeners[type] = f; },
    setLevel(l: Level) { game.level = l; game.status = 'playing'; listeners.level!(l); },
    restart() { game.restarts++; game.status = 'playing'; },
    swap(l: Level) { game.level = l; game.swaps++; },
    tick() { listeners.tick!(game.world); },
    paused: false,
    way: null as Way | null,
    tape: null as number[] | null,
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

  it('dying while a new scenario is being built does not cancel it', async () => {
    const { game, flow } = start();
    flow.shuffle('map');
    game.die();
    await vi.advanceTimersByTimeAsync(700);
    await answer('generate', level(3));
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
    await answer('generate', level(8));
    await vi.advanceTimersByTimeAsync(3000);
    expect(game.level.seed).toBe(8);
  });

  describe('shuffling', () => {
    it('is no round, and brings the same map or another one, at the same difficulty', async () => {
      const { game, flow } = start(), before = flow.rounds.standing;
      flow.shuffle('pieces'); // the first one that is being prepared
      expect([flow.waits, asked.map(a => a.args[0].map.id)]).toEqual(['pieces', ['first-light']]);
      await answer('ahead', level(4));
      expect([game.level.seed, flow.waits, flow.pending]).toEqual([4, null, null]);
      flow.shuffle('map');
      expect(asked.at(-1)).toMatchObject({ what: 'generate', args: [{ difficulty: before.difficulty }] });
      expect(asked.at(-1)!.args[0].map.id).not.toBe('first-light');
      await answer('generate', level(5));
      expect(game.level.seed).toBe(5);
      expect(flow.rounds.standing).toEqual(before);
    });
    it('knows which map it is on, whatever its shape', () => {
      const { game, flow } = start();
      game.level = { ...level(1), mapId: 'sugar-rush/2' };
      flow.shuffle('pieces');
      expect(asked.at(-1)!.args[0].map.id).toBe('sugar-rush');
    });
    it('is there at once, twice in a row, when it was prepared', async () => {
      const { game, flow } = start();
      // two of this map and two others, one after the other
      for (let seed = 10; seed < 14; seed++) await answer('ahead', { ...level(seed), mapId: asked.at(-1)!.args[0].map.id });
      expect(count('ahead')).toBe(4);
      const seen: number[] = [];
      for (const wish of ['pieces', 'pieces', 'map'] as const) { flow.shuffle(wish); await vi.advanceTimersByTimeAsync(1); seen.push(game.level.seed); }
      expect([seen, count('generate')]).toEqual([[10, 12, 11], 0]);
    });
    it('pressed again while it is being built changes nothing', () => {
      const { flow } = start();
      for (let i = 0; i < 4; i++) flow.shuffle('map');
      expect(count('generate')).toBe(1);
    });
    it('pressed the other way, only the newest arrives, and pending waits for it', async () => {
      const { game, flow } = start();
      flow.shuffle('map');
      const first = ready.at(-1)!;
      flow.shuffle('pieces');
      first(level(4));
      await vi.advanceTimersByTimeAsync(10);
      expect([game.level.seed, flow.waits]).toEqual([1, 'pieces']);
      // the one for this map was being prepared already, so that is the one
      await answer('ahead', level(5));
      expect([game.level.seed, flow.pending]).toEqual([5, null]);
    });
    it('works during a death, and the restart does not come on top', async () => {
      const { game, flow } = start();
      game.die();
      flow.shuffle('map');
      await answer('generate', level(6));
      const { restarts } = game;
      await vi.advanceTimersByTimeAsync(2000);
      expect([game.level.seed, game.restarts, game.status]).toEqual([6, restarts, 'playing']);
    });
    it('works right after a win: the round counts, and the harder level stays away', async () => {
      const { game, flow } = start();
      game.win({ path: [] });
      expect(flow.waits).toBeNull();
      flow.shuffle('map');
      await answer('generate', level(6));
      await answer('evolve', level(1));
      await vi.advanceTimersByTimeAsync(3000);
      expect([game.level.seed, flow.rounds.round]).toEqual([6, 2]);
    });
    it('ends the lessons, at once and either way', async () => {
      for (const wish of ['pieces', 'map'] as const) {
        const game = fakeGame(), flow = new Flow(game as unknown as Game);
        asked = [];
        game.level = { ...level(1), mapId: 'lesson-jump' };
        flow.begin({ ...newRun(), lessons: ['high', 'drop'] });
        expect(asked, 'nothing is prepared in a lesson').toEqual([]);
        flow.shuffle(wish);
        await vi.advanceTimersByTimeAsync(1);
        expect([game.level.mapId.startsWith('lesson-'), flow.run.lessons, count('generate')]).toEqual([false, [], 0]);
      }
    });
    it('does nothing while nobody plays', () => {
      const flow = new Flow(fakeGame() as unknown as Game);
      flow.shuffle('map');
      expect([asked, flow.pending]).toEqual([[], null]);
    });
  });

  it('closes a way that is taken for the second time', async () => {
    const { game } = start(), way: Way = { path: Array.from({ length: 90 }, (_, i) => ({ x: 20 + i * 4, y: 100 })) };
    game.win(way);
    expect(asked.find(a => a.what === 'evolve')!.args[3].close).toBeUndefined();
    await answer('evolve', { ...level(1), difficulty: 0.3, pieces: [makePiece('hazard.spikes', 9, 5, 5)] });
    await vi.advanceTimersByTimeAsync(1200);
    game.win(way);
    expect(asked.filter(a => a.what === 'evolve')[1]!.args[3].close).toBe(way);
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
      expect([count('evolve'), count('generate')]).toEqual([0, 1]);
    });
    it('says so once, for the big picture, and bursts where it was', () => {
      const { game, flow } = withIt(3), won: string[] = [], bursts: unknown[] = [];
      flow.onPiece = type => won.push(type);
      vi.spyOn(flow.effects, 'gain').mockImplementation(at => { bursts.push(at); });
      Object.assign(flow.loot, { at: { x: 77, y: 42 } });
      game.win({ path: [] });
      expect([won, bursts]).toEqual([[FAN], [{ x: 77, y: 42 }]]);
      const again = withIt(2); // it is theirs already, so there is nothing with them
      again.flow.onPiece = type => won.push(type);
      again.game.win({ path: [] });
      expect(won).toEqual([FAN]);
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
      game.swap(spikes(20));
      game.win(null as unknown as Way); // nobody can go that way from the start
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
      for (const lose of ['die', 'restart', 'shuffle'] as const) {
        const { game, flow, kept } = withIt(3);
        if (lose === 'die') game.die(); else if (lose === 'restart') flow.restart(); else flow.shuffle('pieces');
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
    await answer('evolve', { ...level(1), pieces: [makePiece('hazard.spikes', 9, 5, 5)] });
    await vi.advanceTimersByTimeAsync(1200);
    expect([game.look, flow.run.twist, prizeCount('broken')]).toEqual([null, null, 1]);
  });

  describe('help', () => {
    const step = (id: number) => ({ ...makePiece('platform.plain', id, 9 + id, 9), origin: 'helper' as const }), saw = makePiece('hazard.spikes', 9, 5, 5);
    const once = { ...level(1), pieces: [saw, step(1)] }, twice = { ...level(1), pieces: [saw, step(1), step(2)] };
    const falls = async (game: { die(): void }, n: number) => { for (let i = 0; i < n; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); } };
    /** Four falls. `there`: and the help has been worked out. */
    const stuck = async (there = true, mapId = 'first-light') => {
      forgetPrizes();
      const game = Object.assign(fakeGame(), { practising: false }), flow = new Flow(game as unknown as Game);
      game.level = { ...level(1), mapId, pieces: [saw] };
      flow.begin({ ...newRun(), difficulty: 0.5, lessons: [] });
      await falls(game, 4);
      if (there) await answer('evolve', { ...once, mapId });
      return { game, flow, ids: () => game.level.pieces.map(p => p.id) };
    };
    it('is offered, and changes nothing by itself', async () => {
      const { game, flow, ids } = await stuck(false);
      expect([flow.offers, count('evolve')]).toEqual([false, 1]);
      expect(asked.find(a => a.what === 'evolve')!.args[3].deaths).toHaveLength(4);
      await answer('evolve', once);
      expect([flow.offers, ids(), flow.rounds.difficulty, game.status]).toEqual([true, [9], 0.5, 'playing']);
      await falls(game, 2);
      expect([flow.offers, ids(), flow.rounds.difficulty]).toEqual([true, [9], 0.5]);
    });
    it('is there at once for whoever takes it, and makes it easier', async () => {
      const { game, flow, ids } = await stuck();
      expect(flow.takeHelp()).toBe(true);
      expect([ids(), flow.offers, game.level.seed]).toEqual([[9, 1], false, 1]);
      expect(flow.rounds.difficulty).toBeLessThan(0.5);
      expect(flow.run.level).toBe(game.level);
    });
    it('appears in the middle of the run', async () => {
      const { game, flow } = await stuck(), set = vi.spyOn(game, 'setLevel'), { restarts } = game;
      flow.takeHelp();
      expect([game.swaps, set.mock.calls.length, game.restarts]).toEqual([1, 0, restarts]);
    });
    it('waits until the player is out of its way, and never begins anew for that', async () => {
      const { game, flow, ids } = await stuck(false), set = vi.spyOn(game, 'setLevel'), { restarts } = game;
      await answer('evolve', { ...once, pieces: [saw, { ...makePiece('block.single', 1, 10, 9), origin: 'helper' }] });
      game.world.player = { x: 10 * 16 + 2, y: 9 * 16 };
      expect([flow.takeHelp(), ids(), flow.offers]).toEqual([true, [9], false]);
      game.tick(); expect(ids()).toEqual([9]);
      game.world.player = { x: 14 * 16, y: 9 * 16 };
      game.tick(); expect(ids()).toEqual([9, 1]);
      game.tick();
      expect([game.swaps, set.mock.calls.length, game.restarts]).toEqual([1, 0, restarts]);
    });
    it('does not come any more once there is another level', async () => {
      const { game, flow } = await stuck(false), mine = { ...level(1), pieces: [saw, step(5)] };
      await answer('evolve', { ...once, pieces: [saw, { ...makePiece('block.single', 1, 10, 9), origin: 'helper' }] });
      game.world.player = { x: 10 * 16 + 2, y: 9 * 16 };
      flow.takeHelp();
      game.swap(mine);
      game.world.player = { x: 14 * 16, y: 9 * 16 };
      game.tick(); game.tick();
      expect(game.level).toBe(mine);
    });
    it('goes away for whoever says no, until it is due again', async () => {
      const { game, flow, ids } = await stuck();
      expect([flow.refuseHelp(), flow.offers, flow.takeHelp(), flow.refuseHelp(), ids()]).toEqual([true, false, false, false, [9]]);
      await falls(game, 2);
      expect(flow.offers).toBe(false);
      await falls(game, 1); await answer('evolve', once);
      expect([flow.offers, flow.rounds.difficulty]).toEqual([true, 0.5]);
      flow.refuseHelp();
      game.win({ path: [] });
      expect(prizeCount('stubborn')).toBe(1);
    });
    it('is not for a level that somebody has changed since', async () => {
      const { game, flow } = await stuck(), mine = { ...level(1), pieces: [saw, step(5)] };
      game.swap(mine);
      expect([flow.offers, flow.takeHelp(), flow.refuseHelp()]).toEqual([false, false, false]);
      expect(game.level).toBe(mine);
    });
    it('comes with more for whoever asks again, and is offered again after more falls', async () => {
      const { game, flow, ids } = await stuck();
      flow.takeHelp();
      const eased = flow.rounds.difficulty;
      expect(flow.takeHelp()).toBe(false); // not yet
      await answer('more', twice);
      expect(flow.offers).toBe(false);
      await falls(game, 3);
      expect(flow.offers).toBe(true);
      flow.takeHelp();
      expect([ids(), flow.rounds.difficulty < eased]).toEqual([[9, 1, 2], true]);
    });
    it('can be left alone, and winning like that leaves a mark', async () => {
      const { game } = await stuck();
      game.win({ path: [] });
      expect(prizeCount('stubborn')).toBe(1);
    });
    it('leaves no mark for whoever took it, or was never asked', async () => {
      const { game, flow } = await stuck();
      flow.takeHelp();
      game.win({ path: [] });
      expect(prizeCount('stubborn')).toBe(0);
      const other = start();
      await falls(other.game, 3);
      other.game.win({ path: [] });
      expect(prizeCount('stubborn')).toBe(0);
    });
    it('is over with the level', async () => {
      const { game, flow } = await stuck();
      game.win({ path: [] });
      expect([flow.offers, flow.takeHelp()]).toEqual([false, false]);
      await answer('evolve', level(2));
      await vi.advanceTimersByTimeAsync(1200);
      expect([game.level.seed, flow.offers, flow.takeHelp()]).toEqual([2, false, false]);
    });
    it('is over after a shuffle, also when it is worked out only then', async () => {
      const { game, flow } = await stuck(false);
      flow.shuffle('map');
      await answer('generate', level(3));
      await answer('evolve', once);
      expect([game.level.seed, flow.offers, flow.takeHelp()]).toEqual([3, false, false]);
    });
    it('waits while one practices', async () => {
      const { game, flow } = await stuck();
      game.practising = true;
      expect([flow.offers, flow.takeHelp()]).toEqual([false, false]);
      game.practising = false;
      expect(flow.offers).toBe(true);
    });
    it('can be had in a lesson, too', async () => {
      const { flow, ids } = await stuck(true, 'lesson-jump');
      expect([flow.offers, flow.takeHelp(), ids()]).toEqual([true, true, [9, 1]]);
    });
    it('turns the light on again', async () => {
      const { flow } = await stuck();
      flow.dress({ kind: 'dark' });
      flow.takeHelp();
      expect(flow.run.twist).toBeNull();
    });
    it('can be taken during a death, and the restart does not come on top', async () => {
      const { game, flow } = await stuck();
      game.die();
      expect(flow.offers).toBe(true);
      flow.takeHelp();
      const { restarts } = game;
      await vi.advanceTimersByTimeAsync(700);
      expect([game.restarts, game.status]).toEqual([restarts, 'playing']);
    });
  });

  it('builds the map after all when preparing it failed', async () => {
    failing = true;
    const { game, flow } = start();
    await vi.advanceTimersByTimeAsync(10);
    failing = false;
    flow.shuffle('map');
    await answer('generate', level(7));
    expect(game.level.seed).toBe(7);
  });
});

describe('a level the player changes in the middle of the run', () => {
  beforeEach(() => { ready = []; asked = []; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const start = (first = level(1)) => {
    const game = fakeGame(), kept: (Level | null)[] = [], flow = new Flow(game as unknown as Game, () => {}, run => kept.push(run.level));
    game.level = first;
    flow.begin({ ...newRun(), lessons: [] });
    return { game, flow, kept };
  };
  const mine = (): Level => ({ ...level(1), pieces: [makePiece('block.single', 1, 20, 6)] });

  it('can be changed while playing, and right after a fall, which then is over', () => {
    const { game, flow } = start();
    expect(flow.beginBuilding()).toBe(true);
    expect(game.restarts).toBe(0);
    game.die();
    expect(flow.beginBuilding()).toBe(true);
    expect([game.status, game.restarts]).toEqual(['playing', 1]);
  });
  it('the picture is whole by then: nothing goes on moving while everything stands still', async () => {
    const { game, flow } = start();
    flow.shuffle('map');
    await answer('generate', { ...level(3), mapId: 'metro' });
    expect([game.level.mapId, flow.effects.wiping]).toEqual(['metro', true]);
    flow.beginBuilding();
    expect(flow.effects.wiping).toBe(false);
  });
  it('not after a win, not while another level is on its way, not behind a menu, and not in a lesson', () => {
    const { game, flow } = start();
    game.paused = true;
    expect(flow.beginBuilding()).toBe(false);
    game.paused = false;
    flow.shuffle('map');
    expect(flow.beginBuilding()).toBe(false);
    const won = start();
    won.game.win(null as unknown as Way);
    expect(won.flow.beginBuilding()).toBe(false);
    expect(start(lessonLevels()[0]!).flow.beginBuilding()).toBe(false);
  });
  it('a win on it is a round like any other', () => {
    const { game, flow } = start();
    game.swap(mine()); flow.built();
    game.win(null as unknown as Way);
    expect(flow.rounds.round).toBe(2);
    const [from, how] = asked.find(a => a.what === 'evolve')!.args;
    expect([from, how]).toEqual([game.level, 'harder']);
  });
  it('is remembered with a proof, which is worked out while the player goes on', async () => {
    const { game, flow, kept } = start();
    game.swap(mine()); flow.built();
    ready[asked.findIndex(a => a.what === 'solve')]!({ solved: true, inputs: [{ left: false, right: true, up: false, down: false, jump: false, run: false }] } as unknown as Level);
    await vi.advanceTimersByTimeAsync(10);
    expect(kept.at(-1)!.proof!.length).toBeGreaterThan(0);
  });
  it('whoever wins first has proven it themselves', () => {
    const { game, flow } = start();
    game.swap(mine()); flow.built();
    game.tape = [3, 4];
    game.win(null as unknown as Way);
    expect(game.level.proof).toEqual([3, 4]);
  });
  it('help that was worked out for the old level is not offered any more', async () => {
    const { game, flow } = start();
    for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
    await answer('evolve', { ...level(1), pieces: [makePiece('platform.plain', 1, 10, 6)] });
    expect(flow.offers).toBe(true);
    game.swap(mine()); flow.built();
    expect(flow.offers).toBe(false);
  });
  it('the engine knows where the player fell, also right after it has offered help for that', async () => {
    const { game, flow } = start();
    for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
    expect([flow.rounds.deathSpots.length, flow.falls.length]).toEqual([0, 4]);
    game.die();
    expect(flow.falls).toHaveLength(5);
    game.swap(mine()); flow.built();
    expect(flow.falls).toHaveLength(0);
  });
  it('nobody builds in the dark, and without a change it is dark again afterwards', () => {
    const game = fakeGame(), draws: ((g: CanvasRenderingContext2D, view: View) => void)[] = [];
    game.overlay = ((draw: (typeof draws)[number]) => { draws.push(draw); }) as typeof game.overlay;
    const flow = new Flow(game as unknown as Game), g = new Proxy({}, { get: () => () => {}, set: () => true }) as CanvasRenderingContext2D;
    flow.begin({ ...newRun(), lessons: [] });
    flow.dress({ kind: 'dark' });
    let building = false;
    flow.building = () => building;
    const dark = (on: boolean) => { building = on; vi.mocked(drawDark).mockClear(); for (const draw of draws) draw(g, { time: 0, calm: true }); return vi.mocked(drawDark).mock.calls.length > 0; };
    expect([dark(false), dark(true), dark(false)]).toEqual([true, false, true]);
  });
  it('with an idea of the engine it gets a little easier, by hand it does not', () => {
    const { flow } = start(), { difficulty } = flow.rounds;
    flow.built();
    expect(flow.rounds.difficulty).toBe(difficulty);
    flow.built([]);
    expect(flow.rounds.difficulty).toBeLessThan(difficulty);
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

  it('there is no help to take there', async () => {
    const game = fakeGame(), flow = new Flow(game as unknown as Game);
    flow.begin({ ...newRun(), difficulty: 0.5, lessons: [] });
    for (let i = 0; i < 4; i++) { game.die(); await vi.advanceTimersByTimeAsync(700); }
    await answer('evolve', { ...level(1), pieces: [{ ...makePiece('platform.plain', 1, 9, 9), origin: 'helper' }] });
    expect(flow.offers).toBe(true);
    flow.stop();
    game.level = level(5);
    expect([flow.offers, flow.takeHelp(), game.level.seed]).toEqual([false, false, 5]);
  });
  it('nothing that was on its way arrives, and nothing counts, until it is back', async () => {
    const game = fakeGame() as ReturnType<typeof fakeGame> & { look?: string | null }, kept: number[] = [];
    const flow = new Flow(game as unknown as Game, () => {}, run => kept.push(run.round));
    flow.begin({ ...newRun(), round: 6, lessons: [], twist: { kind: 'broken', look: 'pyramids' } });
    flow.shuffle('map');
    flow.stop();
    await answer('generate', level(7));
    await answer('ahead', level(8));
    await vi.advanceTimersByTimeAsync(700);
    expect([flow.pending, game.look]).toEqual([null, null]);
    game.setLevel(level(50));
    for (let i = 0; i < 5; i++) game.die();
    game.win({ path: [] });
    flow.takeHelp(); flow.shuffle('pieces');
    await vi.advanceTimersByTimeAsync(2000);
    expect([game.level.seed, asked.length, flow.rounds.round, flow.rounds.totalDeaths, kept]).toEqual([50, 2, 6, 0, [6]]);
    flow.begin({ ...newRun(), round: 6, lessons: [] });
    game.die();
    expect(flow.rounds.totalDeaths).toBe(1);
  });
});
