import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterDef, Level } from '../core/types';
import { LESSONS, lessonOf } from '../maps/lessons';
import type { Flow as FlowType } from './flow';
import type { Game } from './game';
import { lessonLevels, READY } from './ready';
import { readRun, type Run } from './run';
import { isFirstVisit, Start } from './start';
import { stock } from './stock';
import type { Title } from './title';

vi.mock('../generator', async original => ({ ...await original<object>(), evolveAsync: vi.fn(), generateAhead: vi.fn(() => new Promise(() => {})), generateAsync: vi.fn(() => new Promise(() => {})) }));
const { Flow } = await import('./flow');

const who = (id: string) => ({ id }) as CharacterDef;

function page(saved: unknown, o: { first?: boolean; chosen?: CharacterDef } = {}) {
  const listeners: Record<string, (v: unknown) => void> = {}, kept: Run[] = [], picked: string[] = [];
  const game = {
    level: READY.levels[0]!, mode: 'play', status: 'playing', time: 0, character: who('x'), restarts: 0,
    overlay: () => {}, on: (type: string, f: (v: unknown) => void) => { listeners[type] = f; },
    setLevel(l: Level) { game.level = l; listeners.level?.(l); }, restart() { game.restarts++; }, freshKeys() {},
    way: null, win() { game.status = 'won'; listeners.sim!([{ type: 'finish', x: 0, y: 0 }]); },
  };
  const flow = new Flow(game as unknown as Game, () => {}, run => kept.push(structuredClone(run) as Run));
  const title = {
    on: false, kind: null as string | null, index: 0, opened: null as any,
    open(what: any) { title.on = true; title.kind = what.kind; title.opened = what; game.setLevel(what.level ?? what.levels[0]); game.character = what.cast?.[0] ?? game.character; },
    take() { title.on = false; title.kind = null; }, close() { title.take(); },
  };
  const start = new Start({
    game: game as unknown as Game, flow: flow as FlowType, title: title as unknown as Title, saved, first: o.first ?? false,
    cast: () => [who('a'), who('b')], chosen: o.chosen ?? null, onCharacter: c => picked.push(c.id),
  });
  start.open();
  return { game, flow, title, start, kept, picked };
}
const run: Run = { round: 12, best: 23, record: false, difficulty: 0.4, level: READY.levels[2]!, lessons: [], twist: null };

describe('opening the page', () => {
  beforeEach(() => { vi.useFakeTimers(); stock.nothing(); });

  it('for the first time: lessons, always from the first one on', async () => {
    const { flow, title, start, game, kept, picked } = page(undefined, { first: true });
    expect(title.opened.levels.map((l: Level) => l.mapId)).toEqual(LESSONS.map(l => l.map.id));
    title.index = 1;
    game.setLevel(lessonLevels()[1]!);
    expect(kept).toEqual([]); // only watching
    start.play();
    expect([flow.active, flow.rounds.round, picked, game.level.mapId]).toEqual([true, 1, ['a'], LESSONS[0]!.map.id]);
    const seen: string[] = [];
    for (let i = 0; i < LESSONS.length; i++) { game.win(); await vi.advanceTimersByTimeAsync(1200); game.status = 'playing'; seen.push(game.level.mapId); }
    expect(seen.slice(0, -1)).toEqual(LESSONS.slice(1).map(l => l.map.id));
    expect(lessonOf(seen.at(-1)!)).toBeUndefined();
    const round = LESSONS.length + 1;
    expect([flow.rounds.round, flow.rounds.difficulty]).toEqual([round, 0.2]);
    expect(kept.at(-1)).toMatchObject({ round, best: round, lessons: [], level: { mapId: seen.at(-1) } });
  });

  it('is a first visit until somebody has played, also for whoever only looked at the page before', () => {
    for (const saved of [{}, { meeting: { wait: 3 } }]) expect(isFirstVisit(saved), JSON.stringify(saved)).toBe(true);
    for (const saved of [{ infinite: run }, { mode: 'story' as const }, { character: 'fib' }]) expect(isFirstVisit(saved), Object.keys(saved)[0]).toBe(false);
  });

  it('for somebody who has played, but has no run: gentle levels, and their own character', () => {
    const { flow, title, start, picked } = page(undefined, { chosen: who('mine') });
    expect(title.opened.levels).toHaveLength(READY.levels.length);
    expect(title.opened.cast).toEqual([who('mine')]);
    start.play();
    expect([flow.rounds.round, flow.run.lessons, picked]).toEqual([1, [], ['mine']]);
  });

  it('again: the level, its number and the difficulty from last time', () => {
    const { flow, title, start, game } = page(JSON.parse(JSON.stringify(run)));
    expect([title.kind, title.opened.round, game.level]).toEqual(['back', 12, run.level]);
    start.play();
    expect(flow.rounds.standing).toEqual({ round: 12, best: 23, record: false, difficulty: 0.4 });
  });

  it('again, when that level no longer works: another one, but the round stays', () => {
    const { flow, title, start, game } = page({ ...run, level: { ...run.level!, mapId: 'gone' } });
    expect([title.kind, title.opened.round]).toEqual(['back', 12]);
    expect(READY.levels).toContain(game.level);
    start.play();
    expect([flow.rounds.round, flow.rounds.difficulty]).toEqual([12, 0.4]);
  });

  it('and starting over: round 1, and the best round stays', () => {
    const { flow, title, start, kept } = page(run);
    start.again();
    expect([title.on, flow.active]).toEqual([false, true]);
    expect(flow.rounds.standing).toEqual({ round: 1, best: 23, record: false, difficulty: 0.2 });
    expect(kept.at(-1)).toMatchObject({ round: 1, best: 23 });
  });

  it('with everything that belongs to the best level so far, without a word', () => {
    const { start } = page(undefined);
    expect([start.best, stock.mine().length]).toEqual([1, 2]);
    expect([page({ ...run, best: 101 }).start.best, stock.mine().at(-1)]).toEqual([101, 'platform.lift']);
  });

  it('through the menu: from the start of the level, as whoever was chosen there', () => {
    const { flow, start, game } = page(undefined, { first: true });
    game.character = who('b');
    start.playFromMenu();
    expect([flow.active, game.character.id, game.restarts]).toEqual([true, 'b', 1]);
    start.playFromMenu(); // the game is running already
    expect(game.restarts).toBe(1);
  });
});

describe('as one of the modes', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  const last = () => page(JSON.parse(JSON.stringify(run)));

  it('goes on where it was when it is chosen again', () => {
    const { flow, start, game } = last();
    start.play();
    game.win();
    start.leave();
    game.setLevel(READY.levels[5]!); // the other mode plays something
    expect([flow.active, start.pending]).toEqual([false, null]);
    start.enter();
    expect([flow.active, flow.rounds.round, flow.rounds.best, game.level]).toEqual([true, 13, 23, run.level]);
  });
  it('another mode can be chosen before anybody has played, and the run is still there afterwards', () => {
    const { flow, title, start, game } = last();
    start.leave();
    expect([title.on, flow.active, flow.demo]).toEqual([false, false, false]);
    game.setLevel(READY.levels[5]!);
    start.enter();
    expect([flow.rounds.round, game.level]).toEqual([12, run.level]);
  });
  it('begins with the first lesson for somebody who has only played another mode', () => {
    const { flow, start, game } = page(undefined, { first: true });
    start.leave();
    start.enter();
    expect([game.level.mapId, flow.rounds.round, flow.run.lessons.length]).toEqual([LESSONS[0]!.map.id, 1, LESSONS.length - 1]);
  });
});

describe('what was remembered', () => {
  it('is taken as it is when it makes sense', () => expect(readRun(JSON.parse(JSON.stringify(run)))).toEqual(run));
  it('is no run when it makes none', () => {
    for (const bad of [undefined, null, 'x', 7, {}, [], { round: 'x', difficulty: 0.2 }, { round: 3 }, { round: 0, difficulty: 0.2 }, { round: 3, difficulty: 7 }, { round: NaN, difficulty: 0.1 }]) expect(readRun(bad)).toBeNull();
  });
  it('is mended where it can be', () => {
    expect(readRun({ round: 9.7, best: 3, difficulty: 0.5, record: 'yes', level: 'x', lessons: ['wall', 'restart', 'run'], piece: { type: 'gadget.fan', won: 2 } }))
      .toEqual({ round: 9, best: 9, difficulty: 0.5, record: false, level: null, lessons: ['run', 'wall'], twist: null });
    expect(readRun({ ...run, level: { mapId: 'pyramids', pieces: 'none', proof: [1, 2] } })!.level).toBeNull();
  });
});
