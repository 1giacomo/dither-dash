import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEIGHT, TILE, WIDTH } from '../../core/constants';
import type { InputFrame, Level, SimEvent } from '../../core/types';
import { pack } from '../../generator';
import { unpack } from '../../generator/tape';
import { createWorld, stepWorld } from '../../sim/world';
import type { Game } from '../game';
import { cameraFor, LEAF, stripOf } from './board-draw';
import { JOURNEY } from './journey';
import { Progress, type StorySaved } from './progress';
import { LocalRecords } from './records';
import type { Stage } from './stage';
import { Story, type StoryOptions } from './story';

/** As much of the game as the story needs, without a browser. */
class FakeGame {
  level!: Level; world!: ReturnType<typeof createWorld>;
  mode = 'play'; god = false; speed = 1; paused = false; status = 'playing'; time = 0;
  character = { id: 'fib' };
  keys: InputFrame[] = [];
  private heard: ((events: SimEvent[]) => void)[] = [];
  setLevel(level: Level) { this.level = level; this.restart(); }
  restart() { this.world = createWorld(this.level); this.status = 'playing'; this.keys = []; }
  get tape() { return pack(this.keys); }
  underlay() { return () => {}; }
  overlay() { return () => {}; }
  on(name: string, f: (events: SimEvent[]) => void) {
    if (name !== 'sim') return () => {};
    this.heard.push(f); return () => { this.heard = this.heard.filter(h => h !== f); };
  }
  tick(input: InputFrame) {
    this.keys.push(input);
    this.time += 1 / 60;
    const events = stepWorld(this.world, input);
    for (const e of events) if (e.type === 'die') this.status = 'dead'; else if (e.type === 'finish') this.status = 'won';
    if (events.length) for (const h of this.heard) h(events);
  }
}

const daily: Stage = { ...JOURNEY[0]!.stages[0]!, id: 'day-2026-12-29', name: 'Today' };
let game: FakeGame, disk: StorySaved | undefined, story: Story, helped: boolean, said: string[];
const open = (more: Partial<StoryOptions> = {}) => {
  game = new FakeGame();
  const progress = new Progress(disk, s => { disk = JSON.parse(JSON.stringify(s)); });
  story = new Story({
    game: game as unknown as Game, worlds: JOURNEY, progress, records: new LocalRecords(s => progress.run(s)), characters: [],
    announce: t => { said.push(t); }, away: () => false, helped: () => helped, today: () => new Date(2026, 11, 29), build: async () => daily,
    hints: { board() {}, won() {} }, ...more,
  });
  story.enter();
  return story;
};
/** Plays the best run of the level that is on. */
const win = () => { for (const input of unpack(story.race!.stage.level.proof!)) game.tick(input); };
const wait = (seconds: number) => { game.time += seconds; };

beforeEach(() => { disk = undefined; helped = false; said = []; vi.useFakeTimers(); open(); });
afterEach(() => { story.leave(); vi.useRealTimers(); });

describe('the story', () => {
  it('does not build the level of the day before somebody enters', () => {
    const build = vi.fn(async () => daily), progress = new Progress(undefined, () => {});
    const other = new Story({ game: game as unknown as Game, worlds: JOURNEY, progress, records: new LocalRecords(s => progress.run(s)), characters: [], announce() {}, away: () => false, helped: () => false, today: () => new Date(2026, 11, 29), build, hints: { board() {}, won() {} } });
    expect(build).not.toHaveBeenCalled();
    other.enter();
    expect(build).toHaveBeenCalledOnce();
    other.leave();
  });
  it('begins on the board, and the first level is one press away', () => {
    expect([story.race, game.paused]).toEqual([null, true]);
    story.press('ok');
    expect(story.race!.stage.id).toBe('first-light-1');
    expect([game.paused, game.level]).toEqual([false, JOURNEY[0]!.stages[0]!.level]);
  });
  it('keeps the result at the flag until one goes on, and then lands in the next level', () => {
    story.press('ok');
    win();
    expect(story.race!.result).toMatchObject({ better: true, counts: true });
    expect(story.press('ok'), 'jump is still held').toBe(false);
    wait(1);
    expect(story.press('ok')).toBe(true);
    expect([story.race!.stage.id, story.race!.result, game.paused]).toEqual(['first-light-2', null, false]);
  });
  it('always has a next level: at the end one that is still to be beaten, and then from the first one on', () => {
    const all = JOURNEY.flatMap(w => w.stages), seen: string[] = [];
    story.press('ok');
    for (let i = 0; i < all.length + 1; i++) { seen.push(story.race!.stage.id); win(); wait(1); story.press('ok'); }
    expect(seen).toEqual([...all.map(s => s.id), all[0]!.id]);
  });
  it('starts again at once, also from the flag', () => {
    story.press('ok');
    win();
    story.restart();
    expect([game.status, game.world.tick, !!story.race]).toEqual(['playing', 0, true]);
    expect(story.race!.ghost, 'the run just now is the ghost').not.toBe(null);
  });
  it('tries again by itself after a fall', () => {
    story.press('ok');
    const { proof } = story.race!.stage.level, still = { ...unpack(proof!)[0]!, left: false, right: false, jump: false };
    // over the gap, next to where the ground ends
    Object.assign(game.world.player, { x: 8.5 * TILE, y: 15 * TILE });
    for (let i = 0; i < 100 && game.status === 'playing'; i++) game.tick(still);
    expect(game.status).toBe('dead');
    vi.advanceTimersByTime(700);
    expect(game.status).toBe('playing');
  });
  it('remembers times, and where one was', () => {
    story.press('ok'); win(); wait(1); story.press('ok');
    story.leave();
    open();
    story.press('left');
    story.press('ok');
    expect(story.race!.mine!.ticks).toBe(story.race!.par);
  });
  it('goes no further than the first closed level', () => {
    for (let i = 0; i < 20; i++) story.press('right');
    story.press('ok');
    expect(story.race).toBe(null);
    expect(said[said.length - 1]).toContain('still closed');
    story.press('left');
    story.press('ok');
    expect(story.race!.stage.id).toBe('first-light-3');
  });
  it('leaves a level for the board, and leaves the way from there to the menu to others', () => {
    story.press('ok');
    expect([story.press('back'), story.press('start')], 'the menu opens in front of the level').toEqual([false, false]);
    expect(story.leaveLevel()).toBe(true);
    expect([story.race, game.paused]).toEqual([null, true]);
    expect([story.press('start'), story.leaveLevel()]).toEqual([false, false]);
  });
  it('turns the ghost on and off', () => {
    story.press('ok');
    story.press('ghost');
    expect(disk!.ghost).toBe(false);
    story.press('ghost');
    expect(disk!.ghost).toBe(true);
  });
});

describe('what does not count', () => {
  const tries: [string, () => void][] = [
    ['practice help', () => { helped = true; }], ['no dying', () => { game.god = true; }], ['slow motion', () => { game.speed = 0.5; }],
    ['a changed level', () => { game.setLevel({ ...game.level, pieces: game.level.pieces.map((p, i) => (i ? p : { ...p, params: { ...p.params, extra: 1 } })) }); }],
  ];
  for (const [what, help] of tries) it(what, () => {
    story.press('ok');
    help();
    win();
    expect(story.race!.result).toMatchObject({ counts: false, better: false });
    expect(disk?.runs?.['first-light-1']).toBe(undefined);
  });
  it('debug mode', () => {
    story.press('ok');
    game.mode = 'edit';
    win();
    expect(story.race!.result).toBe(null);
  });
});

describe('the level of the day', () => {
  it('does not begin behind the menu or in debug mode, but waits to be chosen again', async () => {
    for (const where of ['menu', 'debug']) {
      story.leave();
      let ready!: (stage: Stage) => void, menu = false;
      open({ build: () => new Promise(done => { ready = done; }), away: () => menu });
      story.press('up'); story.press('ok');
      if (where === 'menu') menu = true; else game.mode = 'edit';
      ready(daily);
      await Promise.resolve();
      expect([story.race, game.paused], where).toEqual([null, true]);
      menu = false; game.mode = 'play';
      story.press('ok');
      expect(story.race!.stage, where).toBe(daily);
    }
  });
  it('is up in the corner, and has its own times', async () => {
    await vi.advanceTimersByTimeAsync(1);
    story.press('up');
    story.press('ok');
    expect(story.race!.stage.id).toBe('day-2026-12-29');
    win();
    expect(Object.keys(disk!.runs!)).toEqual(['day-2026-12-29']);
  });
  it('starts as soon as it is built when somebody already waits for it', async () => {
    let ready!: (stage: Stage) => void;
    open({ build: () => new Promise(done => { ready = done; }) });
    story.press('up');
    story.press('ok');
    expect(story.race).toBe(null);
    ready(daily);
    await vi.advanceTimersByTimeAsync(1);
    expect(story.race!.stage).toBe(daily);
  });
  it('does not pull anybody out of something else', async () => {
    let ready!: (stage: Stage) => void;
    open({ build: () => new Promise(done => { ready = done; }) });
    story.press('up'); story.press('ok'); story.press('down'); story.press('ok');
    ready(daily);
    await vi.advanceTimersByTimeAsync(1);
    expect(story.race!.stage.id).toBe('first-light-1');
  });
});

describe('the mouse', () => {
  it('picks a place, and plays where one already is', () => {
    const { journey, camera } = story as unknown as { journey: Parameters<typeof cameraFor>[0]; camera: number }, at = (i: number) => journey.places[i]!.box;
    story.click(at(1).x - camera + 5, at(1).y + 5);
    expect(story.race).toBe(null);
    story.click(at(1).x - camera + 5, at(1).y + 5);
    expect(story.race!.stage.id).toBe('first-light-2');
  });
  it('picks from the strip and the calendar', () => {
    const { journey } = story as unknown as { journey: Parameters<typeof stripOf>[0] };
    expect(story.over(WIDTH / 2, 2)).toBe(false);
    expect(story.over(LEAF.x + 5, LEAF.y + 5)).toBe(true);
    story.click(stripOf(journey)[2]!.x, HEIGHT - 5);
    expect(said[said.length - 1]).toContain(journey.places[2]!.stage.name);
    story.click(LEAF.x + 5, LEAF.y + 5);
    expect(said[said.length - 1]).toContain('day');
  });
});
