import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InputFrame, Level, Piece } from '../core/types';
import { inHand } from '../game/controls';
import { makePiece, PIECES } from '../pieces';
import { readyLevels } from '../game/ready';
import { createWorld, stepWorld } from '../sim/world';
import type { BuildPad } from '../motion/gamepad';
import { commands, firstWords, HIGH } from './draw';
import { Build } from './build';
import { Hand } from './hand';
import { Ideas, words } from './ideas';
import { fits, pieceAt, type Site } from './level';

const FIRST = ['gadget.trampoline', 'block.single'];
const lift = { ...makePiece('platform.lift', 2, 20, 6) }, saw = makePiece('hazard.saw', 1, 12, 6), tramp = makePiece('gadget.trampoline', 3, 28, 8);
const level = (pieces: Piece[] = [saw, lift, tramp]): Level =>
  ({ mapId: 'first-light', seed: 1, difficulty: 0.3, start: { col: 2, row: 10 }, goal: { col: 44, row: 10 }, pieces, proof: [1, 2], teams: [[1, 2]] });

/** A game that only knows its level. */
function site(l = level()) {
  const it = {
    level: l, world: createWorld(l), paused: false, bottom: 384, fresh: 0,
    swap(next: Level) { const { player } = it.world; it.level = next; it.world = { ...createWorld(next), player }; },
    freshKeys() { it.fresh++; },
  };
  return it;
}
const middle = (p: Piece) => ({ x: (p.col + p.cols / 2) * 16, y: (p.row + p.rows / 2) * 16 });
const EMPTY = { x: 600, y: 100 };

describe('the hand', () => {
  const start = (s: Site = site(), shelf = FIRST) => { const hand = new Hand(s, () => shelf); hand.begin(EMPTY); return hand; };

  it('puts down what is chosen, right under it, and can do so again', () => {
    const s = site(), hand = start(s);
    hand.pick(1);
    expect(hand.act()).toBe('put');
    expect(s.level.pieces).toHaveLength(4);
    const put = s.level.pieces[3]!;
    expect([put.type, put.col, put.row, put.id]).toEqual(['block.single', 37, 6, 4]);
    // the same spot is taken now: pointing at it takes the piece up again
    expect(hand.act()).toBe('took');
    expect(s.level.pieces).toHaveLength(3);
    hand.point({ x: 640, y: 100 });
    expect(hand.act()).toBe('put');
    expect(s.level.pieces).toHaveLength(4);
  });
  it('the engine works with an edited level like with its own: only the proof is gone', () => {
    const s = site(), hand = start(s);
    hand.act();
    expect(s.level.proof).toBeUndefined();
    expect(s.level.teams).toBeUndefined();
    expect(s.level.pieces.every(p => p.origin !== 'edited')).toBe(true);
    expect([s.level.seed, s.level.mapId]).toEqual([1, 'first-light']);
  });
  it('only pieces one has can be moved, all others can only go', () => {
    const s = site(), hand = start(s);
    for (const p of [saw, lift]) {
      hand.point(middle(p));
      expect(hand.allowed(hand.under!)).toBe('away');
      expect(hand.act()).toBe(false);
      expect(s.level.pieces).toContain(p);
      expect(hand.away()).toBe(true);
      expect(s.level.pieces).not.toContain(p);
    }
    hand.point(middle(tramp));
    expect(hand.act()).toBe('took');
    const more = start(site(), [...FIRST, 'platform.lift']);
    more.point(middle(lift));
    expect(more.act()).toBe('took');
  });
  it('the machine of a map stays', () => {
    const machine = makePiece(PIECES.find(d => d.home)!.type, 1, 20, 6), s = site(level([machine])), hand = start(s);
    hand.point(middle(machine));
    expect(hand.allowed(hand.under!)).toBe('fixed');
    expect(hand.act()).toBe(false);
    expect(hand.away()).toBe(false);
    expect(s.level.pieces).toEqual([machine]);
  });
  it('goes back step by step, also after moving and throwing away', () => {
    const s = site(), hand = start(s), begin = s.level;
    hand.act();
    const one = s.level;
    hand.point(middle(tramp)); hand.act(); hand.point({ x: 300, y: 60 }); hand.act();
    const two = s.level;
    hand.point(middle(saw)); hand.away();
    expect(hand.undo()).toBe(true); expect(s.level).toBe(two);
    expect(hand.undo()).toBe(true); expect(s.level).toBe(one);
    expect(hand.undo()).toBe(true); expect(s.level).toBe(begin);
    expect(hand.undo()).toBe(false);
  });
  it('what is still in the hand goes back to where it was', () => {
    for (const stop of [(h: Hand) => h.end(), (h: Hand) => h.undo(), (h: Hand) => h.pick(1)]) {
      const s = site(), hand = start(s), begin = s.level;
      hand.point(middle(tramp)); hand.act();
      expect(s.level.pieces).toHaveLength(2);
      stop(hand);
      expect(s.level).toBe(begin);
    }
  });
  it('thrown away while in the hand, it can come back', () => {
    const s = site(), hand = start(s), begin = s.level;
    hand.point(middle(tramp)); hand.act();
    expect(hand.away()).toBe(true);
    expect(hand.carries).toBe(false);
    expect(s.level.pieces).toHaveLength(2);
    hand.undo();
    expect(s.level).toBe(begin);
  });
  it('nothing goes on top of something, of the player, the start or the goal', () => {
    const s = site(), at = (col: number, row: number) => fits(s, makePiece('block.single', 9, col, row));
    expect(at(30, 4)).toBe(true);
    expect(at(saw.col, saw.row)).toBe(false);
    expect(at(44, 10)).toBe(false);
    expect(at(44, 9)).toBe(false);
    expect(at(2, 10)).toBe(false);
    s.world.player.x = 30 * 16; s.world.player.y = 4 * 16;
    expect(at(30, 4)).toBe(false);
    // a power-up may: it is simply picked up
    expect(fits(s, makePiece('power.shield', 9, 30, 4))).toBe(true);
    const hand = start(s);
    hand.point({ x: 30.5 * 16, y: 4.5 * 16 }); hand.choose(1);
    expect(hand.fits).toBe(false);
    expect(hand.act()).toBe(false);
  });
  it('turns pieces that can be turned, and stays inside the level', () => {
    const hand = start(site(), ['block.steps', 'gadget.trampoline', 'block.single']);
    const seen = new Set<number>();
    for (let i = 0; i < 4; i++) { seen.add(hand.piece.rot); hand.turn(); }
    if (hand.canTurn) expect(seen.size).toBeGreaterThan(1);
    for (const x of [-99, 2000]) for (const y of [-99, 2000]) {
      hand.point({ x, y });
      const p = hand.piece;
      expect(p.col >= 0 && p.row >= 0 && p.col + p.cols <= 48 && p.row + p.rows <= 24).toBe(true);
    }
  });
  it('finds a moving part away from its tiles', () => {
    const s = site(), rt = s.world.pieces.find(rt => rt.piece === lift)!;
    for (let i = 0; i < 120; i++) rt.def.step?.(rt, 1 / 60, s.world);
    const c = rt.def.colliders(rt)[0]!;
    expect(pieceAt(s, { x: c.x + c.w / 2, y: c.y + 1 })).toBe(lift);
  });
});

describe('ideas', () => {
  const plus = (n: number): Level => level([saw, lift, tramp, makePiece('platform.plain', 10 + n, 10 + n * 4, 3)]);
  const less = level([lift, tramp]);

  it('shows up to three that differ, then building', async () => {
    const answers = [plus(1), plus(1), plus(2), less], ideas = new Ideas(async () => answers.shift() ?? null);
    await ideas.ask(level(), []);
    expect(ideas.list.map(words)).toEqual([['Add', 'Platform'], ['Add', 'Platform'], ['Take away', 'Saw']]);
    expect(ideas.idea).toBe(ideas.list[0]);
    ideas.pick(-1);
    expect(ideas.building).toBe(true);
    expect(ideas.idea).toBeNull();
    ideas.pick(1);
    expect(ideas.idea).toBe(ideas.list[0]);
  });
  it('a card names every piece it stands for', () => {
    const piece = (type: string) => makePiece(type, 1, 3, 3), [platform, pad, saw] = [piece('platform.plain'), piece('gadget.trampoline'), piece('hazard.saw')];
    expect(words({ added: [platform, pad], removed: [] })).toEqual(['Add', 'Platform and Trampoline']);
    expect(words({ added: [platform, platform], removed: [] })).toEqual(['Add', '2 x Platform']);
    expect(words({ added: [platform, pad, saw], removed: [] })).toEqual(['Add', 'Platform and 2 more']);
    expect(words({ added: [platform, pad], removed: [saw] })).toEqual(['Swap', 'Saw for Platform and 1 more']);
  });
  it('without any idea there is still building', async () => {
    const ideas = new Ideas(async () => { throw new Error('no'); });
    await ideas.ask(level(), []);
    expect(ideas.busy).toBe(false);
    expect(ideas.building).toBe(true);
  });
  it('a change that changes nothing is no idea', async () => {
    const ideas = new Ideas(async () => level());
    await ideas.ask(level(), []);
    expect(ideas.list).toHaveLength(0);
  });
  it('nothing arrives any more once nobody looks', async () => {
    let give = (_: Level) => {};
    const ideas = new Ideas(() => new Promise(done => { give = done; })), asking = ideas.ask(level(), []);
    ideas.forget();
    give(plus(1));
    await asking;
    expect(ideas.list).toHaveLength(0);
  });
  it('whoever has already chosen to build keeps that choice when one more idea arrives', async () => {
    const give: ((l: Level) => void)[] = [], ideas = new Ideas(() => new Promise(done => { give.push(done); }));
    void ideas.ask(level(), []);
    give[0]!(plus(1)); await vi.waitFor(() => expect(ideas.list).toHaveLength(1));
    ideas.pick(1);
    expect(ideas.building).toBe(true);
    give[1]!(plus(2)); await vi.waitFor(() => expect(ideas.list).toHaveLength(2));
    expect(ideas.building).toBe(true);
  });
  it('a press right when the first idea arrives was meant for building', async () => {
    let time = 10;
    const ideas = new Ideas(async () => plus(1), () => time);
    expect(ideas.slipped).toBe(false);
    await ideas.ask(level(), []);
    expect([ideas.building, ideas.slipped]).toEqual([false, true]);
    time += 1;
    expect(ideas.slipped).toBe(false);
    await ideas.ask(level(), []); ideas.choose(0);
    expect(ideas.slipped).toBe(false); // chosen on purpose
  });
});

describe('building in the middle of a run', () => {
  let time = 0;
  beforeEach(() => { inHand.pad = null; });
  const IDEA = level([lift, tramp]), IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
  const pad = (...pressed: BuildPad['pressed'][number][]): BuildPad => ({ pressed, ways: [], cross: false, stick: { x: 0, y: 0 }, turn: 0 });
  /** `seen`: seconds since the idea came. */
  async function start(ready = true, seen = 1) {
    const game = site(), done = vi.fn();
    const build = new Build(game, { shelf: () => FIRST, idea: async (_, kind) => (kind === 'less' ? IDEA : null), falls: () => [], begin: () => ready, onDone: done, announce: () => {}, now: () => time });
    build.toggle();
    await vi.waitFor(() => expect(build.ideas.busy).toBe(false));
    time += seen;
    return { game, build, done };
  }

  it('everything stands still, and goes on with the first key that moves the player', async () => {
    const { game, build, done } = await start();
    expect([build.open, game.paused]).toEqual([true, true]);
    build.toggle();
    expect([build.open, build.resting, game.paused]).toEqual([false, true, true]);
    expect(done).toHaveBeenCalledWith(false, undefined);
    const right = { ...IDLE, right: true };
    build.wake(right); // held since before
    expect(game.paused).toBe(true);
    build.wake(IDLE); build.wake(right);
    expect([game.paused, build.resting, game.fresh]).toEqual([false, false, 1]);
  });
  it('does not open at a bad moment', async () => {
    const { game, build } = await start(false);
    expect([build.open, game.paused]).toEqual([false, false]);
  });
  it('an idea is taken with one button', async () => {
    const { game, build, done } = await start(), { player } = game.world;
    build.pad(pad('bottom', 'ok'), 0.016);
    expect(game.level).toBe(IDEA);
    expect(game.world.player).toBe(player);
    expect(build.open).toBe(false);
    expect(done).toHaveBeenCalledWith(true, []);
  });
  it('but not when it has only just slipped under the thumb', async () => {
    const { game, build } = await start(true, 0), before = game.level;
    build.pad(pad('bottom', 'ok'), 0.016);
    expect([game.level === before, build.open]).toEqual([true, true]);
    expect(build.ideas.busy).toBe(false);
    build.pad(pad(), 0.016);
    expect(build.hand.type).toBe('gadget.trampoline');
  });
  it('no idea puts something solid where the player is right now', async () => {
    const game = site(), wall = makePiece('block.wall', 9, 30, 4);
    game.world.player.x = 30 * 16; game.world.player.y = 5 * 16;
    const build = new Build(game, { shelf: () => FIRST, idea: async l => ({ ...l, pieces: [...l.pieces, wall] }), falls: () => [], begin: () => true, onDone: () => {}, announce: () => {} });
    build.show();
    await vi.waitFor(() => expect(build.ideas.busy).toBe(false));
    expect(build.ideas.list).toHaveLength(0);
  });
  it('for the very first time, the new piece is in the hand at once, where it fits, and there are no ideas', () => {
    inHand.pad = null;
    const game = site(), idea = vi.fn(), done = vi.fn(), shelf = [...FIRST, 'platform.plain'];
    const build = new Build(game, { shelf: () => shelf, idea, falls: () => [], begin: () => true, onDone: done, announce: () => {} }), { x } = game.world.player;
    build.show('platform.plain');
    expect([build.open, game.paused, build.hand.type, build.hand.fits, idea.mock.calls.length]).toEqual([true, true, 'platform.plain', true, 0]);
    expect(build.hand.at.x).toBeGreaterThan(x); // on the way to the flag
    build.key('Space');
    expect(game.level.pieces.at(-1)!.type).toBe('platform.plain');
    build.key('Tab');
    expect(done).toHaveBeenCalledWith(true, undefined);
    expect([firstWords(false, null), firstWords(true, null)]).toEqual(['Time stands still   [Space] place it   [Tab] go on', '[Tab] go on']);
  });
  it('the first piece can be seen and placed on every map, whatever passes by, and however low one begins', () => {
    const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false }, shelf = [...FIRST, 'platform.plain'];
    for (const l of readyLevels()) {
      const game = site(l), build = new Build(game, { shelf: () => shelf, idea: async () => null, falls: () => [], begin: () => true, onDone: () => {}, announce: () => {} });
      for (let t = 0; t < 600 && !game.world.player.dead; t++) {
        stepWorld(game.world, IDLE);
        if (t % 40) continue;
        build.show('platform.plain');
        const { hand } = build;
        expect([hand.fits, hand.under, hand.at.y < game.bottom - HIGH.hand], `${l.mapId} at ${t}`).toEqual([true, null, true]);
        build.close(false);
      }
    }
  });
  it('looks for room when there is none where it would like to be', () => {
    const wall = { ...makePiece('block.single', 9, 3, 3), cols: 12, rows: 12 }, game = site(level([wall])), hand = new Hand(game, () => FIRST);
    hand.begin(middle(wall));
    hand.offer('block.single');
    expect([hand.type, hand.fits]).toEqual(['block.single', true]);
  });
  /** With a gamepad, and past the ideas. */
  async function byHand() {
    const all = await start(), { build } = all;
    inHand.pad = 'Xbox';
    build.pad(pad(), 0.016);
    build.pad({ ...pad(), ways: ['up'], cross: true }, 0.016);
    expect(build.hand.type).toBe('gadget.trampoline');
    build.pad(pad(), 0.016);
    return all;
  }
  it('up leads from the ideas into the level, and the way up does not move the piece yet', async () => {
    const { build } = await start();
    inHand.pad = 'Xbox';
    build.pad(pad(), 0.016);
    build.pad({ ...pad(), ways: ['up'], cross: true }, 0.016);
    const at = { ...build.hand.at }, { row } = build.hand.piece;
    for (let i = 0; i < 5; i++) build.pad({ ...pad(), ways: ['up'], cross: true }, 0.016);
    expect(build.hand.at).toEqual(at);
    build.pad(pad(), 0.016);
    build.pad({ ...pad(), ways: ['up'], cross: true }, 0.016);
    expect(build.hand.piece.row).toBe(row - 1);
  });
  it('the left stick moves the piece anywhere, the cross moves it by one tile', async () => {
    const { build } = await byHand(), from = { ...build.hand.at };
    build.pad({ ...pad(), stick: { x: 1, y: -1 }, ways: ['right'] }, 0.1);
    expect([build.hand.at.x > from.x, build.hand.at.y < from.y]).toEqual([true, true]);
    build.pad(pad(), 0.016);
    // whatever its size, and wherever in a tile the stick has left it
    for (const next of ['r1', 'l1'] as const) for (let x = 200; x < 216; x += 3) {
      build.pad(pad(next), 0.016);
      build.hand.point({ x, y: x });
      const { piece } = build.hand;
      for (const [way, col, row] of [['left', -1, 0], ['down', 0, 1], ['right', 1, 0], ['up', 0, -1]] as const) {
        const { piece: { col: c, row: r } } = build.hand;
        build.pad({ ...pad(), ways: [way], cross: true }, 0.016);
        expect([build.hand.piece.col, build.hand.piece.row], `${piece.type} ${x} ${way}`).toEqual([c + col, r + row]);
      }
    }
  });
  it('all four shoulder buttons change the piece, and leave it where it is', async () => {
    const { build } = await byHand(), at = { ...build.hand.at };
    const seen = (['r1', 'l1', 'r2', 'l2'] as const).map(b => { build.pad(pad(b), 0.016); return build.hand.type; });
    expect(seen).toEqual(['block.single', 'gadget.trampoline', 'block.single', 'gadget.trampoline']);
    expect(build.hand.at).toEqual(at);
  });
  it('places, deletes and takes back with one button each', async () => {
    const { game, build } = await byHand(), n = game.level.pieces.length;
    build.pad(pad('r1'), 0.016);
    build.pad(pad('bottom', 'ok'), 0.016); expect(game.level.pieces).toHaveLength(n + 1);
    build.pad(pad('left'), 0.016); expect(game.level.pieces).toHaveLength(n);
    build.pad(pad('top'), 0.016); expect(game.level.pieces).toHaveLength(n + 1);
    build.pad(pad('top'), 0.016); expect(game.level.pieces).toHaveLength(n);
  });
  it('the back button and start go on', async () => {
    for (const b of ['back', 'start'] as const) {
      const { build } = await start();
      build.pad(pad(b), 0.016);
      expect(build.open).toBe(false);
    }
  });
  it('only the block says what can be done with it, and never how to place or move', async () => {
    const { build } = await byHand();
    expect(commands(build.hand, 'Xbox')).toBe('');
    build.pad(pad('r1'), 0.016); build.pad(pad('bottom', 'ok'), 0.016);
    expect(commands(build.hand, 'Xbox')).toBe('[xbox bottom] move [xbox left] delete');
    expect(commands(build.hand, null)).toBe('[Click] move [X] delete');
  });
  it('works with the keyboard alone', async () => {
    const { game, build } = await start();
    build.key('ArrowLeft'); build.key('Enter');
    build.key('KeyE');
    for (let i = 0; i < 12; i++) build.key('ArrowUp', i > 0);
    const n = game.level.pieces.length;
    build.key('Space');
    expect(game.level.pieces).toHaveLength(n + 1);
    build.key('Space', true); // still held: not another one
    build.key('KeyX');
    expect(game.level.pieces).toHaveLength(n);
    expect(build.key('Tab')).toBe(true);
    expect(build.open).toBe(false);
    expect(build.key('KeyX')).toBe(false);
  });
  it('works with the mouse: a click in the level begins to build there', async () => {
    const { game, build } = await start(), n = game.level.pieces.length;
    build.down(EMPTY);
    expect(game.level.pieces).toHaveLength(n);
    build.down(EMPTY); build.let(EMPTY);
    expect(game.level.pieces).toHaveLength(n + 1);
    // dragged somewhere else in one go
    build.down(EMPTY); build.move({ x: 500, y: 60 }); build.let({ x: 500, y: 60 });
    expect(game.level.pieces).toHaveLength(n + 1);
    expect(game.level.pieces.at(-1)!.col).toBe(30);
    build.down({ x: 500, y: 60 }, true);
    expect(game.level.pieces).toHaveLength(n);
  });
  it('opens again while the world still waits for the player', () => {
    const game = site();
    let allowed = true;
    // like the real game: whoever has paused it does not want to be disturbed
    const build = new Build(game, { shelf: () => [], begin: () => allowed && !game.paused, idea: () => new Promise(() => {}), falls: () => [], onDone: () => {}, announce: () => {} });
    build.show(); build.close();
    build.show();
    expect([build.open, build.resting, game.paused]).toEqual([true, false, true]);
    build.close();
    allowed = false;
    build.show();
    expect([build.open, build.resting, game.paused]).toEqual([false, true, true]);
  });
  it('another level or a menu ends it at once, also while the world still waits', async () => {
    const { game, build } = await start();
    build.stop();
    expect([build.open, build.resting, game.paused]).toEqual([false, false, false]);
    build.show(); build.close();
    expect([build.resting, game.paused]).toEqual([true, true]);
    build.stop();
    expect([build.resting, game.paused]).toEqual([false, false]);
    // a menu has paused the game by itself: that is none of its business
    game.paused = true;
    build.stop();
    expect(game.paused).toBe(true);
  });
});
