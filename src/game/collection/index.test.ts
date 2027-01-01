import { afterEach, describe, expect, it, vi } from 'vitest';
import { STARTERS } from '../../characters';
import type { PadPress } from '../../motion/gamepad';
import { FIRST_PIECES } from '../stock';
import { Collection } from '.';
import type { Part } from './groups';
import { unitFor } from './sheet';
import { fakePage } from './testing';

/** Words in caps need a real canvas. Here nobody reads them. */
vi.mock('../../design/caps', () => ({ capTextSize: () => ({ w: 20, h: 14 }), drawCapText: () => {} }));

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function setup() {
  const { root, box, at, button, key } = fakePage(), mine: Record<Part, string[]> = { people: STARTERS.map(c => c.id), pieces: [...FIRST_PIECES] }, log: string[] = [], state = { me: 'fib' };
  const collection = new Collection(root, {
    mine: part => mine[part], reached: () => 42, playing: () => state.me, onPlay: id => { state.me = id; log.push(`play ${id}`); }, calm: () => true, onBack: () => log.push('back'), onClose: () => log.push('close'),
  });
  mine.people.push('bug'); // joined while playing
  collection.show();
  const press = (...all: PadPress[]) => all.forEach(what => collection.press(what));
  return { collection, box, log, state, mine, press, key, button, at };
}

describe('the collection on the screen', () => {
  it('begins with whoever came last, and is a button for everybody one knows about', () => {
    const { box, at, button } = setup();
    expect([box.hidden, at()]).toEqual([false, 'bug']);
    expect(box.children.map((b: any) => b.dataset.id).filter((id: string) => id[0] !== '@')).toHaveLength(10);
    expect([button('bug').ariaLabel, button('alpha').ariaLabel, button('fib').ariaLabel]).toEqual(['Bug, Cold blood, 1 of 4', 'Missing, Cold blood, 1 of 4', 'Fib, you play as them']);
  });
  it('plays as the chosen one and stays open, but not as somebody who is missing', () => {
    const { collection, log, press, at } = setup();
    press('ok');
    expect([log, collection.open]).toEqual([['play bug'], true]);
    press('right', 'ok');
    expect([at(), log]).toEqual(['alpha', ['play bug']]);
  });
  it('switches between characters and pieces with the triggers, Q and E', () => {
    const { press, key, at, log } = setup();
    press('r2');
    expect(at()).toBe('gadget.trampoline');
    press('ok'); // a piece is only to look at
    key('KeyQ');
    expect(at()).toBe('bug');
    key('KeyE'); key('ArrowRight');
    expect(at()).toBe('gadget.ice');
    expect(log).toEqual([]);
  });
  it('says at which level a missing piece comes', () => {
    const { press, button } = setup();
    press('r2');
    expect(['gadget.trampoline', 'gadget.ice', 'gadget.booster'].map(id => button(id).ariaLabel))
      .toEqual(['Trampoline, Floors, 1 of 5', 'Ice, comes at level 40, Floors, 1 of 5', 'Booster, comes at level 340, Floors, 1 of 5']);
  });
  it('goes back to the menu, or straight on with the game', () => {
    const { collection, box, press, log } = setup();
    press('back');
    expect([collection.open, box.hidden, log]).toEqual([false, true, ['back']]);
    collection.show();
    press('start');
    expect([collection.open, log]).toEqual([false, ['back', 'close']]);
  });
  it('can be clicked: once to choose, and again to play', () => {
    const { button, at, log } = setup();
    button('moss').click();
    expect([at(), log]).toEqual(['moss', []]);
    button('moss').click();
    button('@pieces').click();
    expect([at(), log]).toEqual(['gadget.trampoline', ['play moss']]);
    button('@back').click();
    expect(log).toEqual(['play moss', 'back']);
  });
  it('keeps Tab inside: the part, the chosen one, back', () => {
    const { key, at } = setup(), seen: string[] = [];
    key('KeyE');
    for (let i = 0; i < 4; i++) { expect(key('Tab').prevented).toBe(true); seen.push(at()); }
    expect(seen).toEqual(['@back', '@pieces', 'gadget.trampoline', '@back']);
    key('Tab', { shiftKey: true });
    expect(at()).toBe('gadget.trampoline');
  });
  it('picks nobody with the Enter that opened it', () => {
    const { key } = setup();
    expect(key('Enter', { repeat: true }).prevented).toBe(true);
    expect(key('Enter').prevented).toBeUndefined();
  });
});

describe('the size of a pixel', () => {
  it('is a whole number, with room for a building on every screen', () => {
    expect([unitFor(1280, 760), unitFor(2560, 1440), unitFor(1170, 2532), unitFor(300, 200)]).toEqual([3, 6, 5, 1]);
  });
});
