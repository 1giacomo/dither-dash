import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTERS } from '../../characters';
import type { PadPress } from '../../motion/gamepad';
import { FIRST_PIECES } from '../stock';
import { Collection, unitFor } from '.';
import type { Part } from './groups';

/** Words in caps need a real canvas. Here nobody reads them. */
vi.mock('../../design/caps', () => ({ capTextSize: () => ({ w: 20, h: 14 }), drawCapText: () => {} }));

/** Just enough page: a canvas that takes every drawing, and buttons that can have the focus. */
let focused: any = null;
function element(kind: string): any {
  const heard = new Map<string, ((e: any) => void)[]>(), children: any[] = [];
  const el: any = {
    kind, children, dataset: {}, style: {}, hidden: true, clientWidth: 1280, clientHeight: 760, width: 1, height: 1, parent: null,
    append(child: any) { children.push(child); child.parent = el; }, remove() { el.parent.children.splice(el.parent.children.indexOf(el), 1); },
    addEventListener(type: string, f: (e: any) => void) { heard.set(type, [...(heard.get(type) ?? []), f]); },
    /** Like in a browser, whatever is around it hears it as well. */
    say(type: string, e: any = {}) { e = { target: el, preventDefault() { e.prevented = true; }, ...e }; for (let at = el; at; at = at.parent) for (const f of at.heard(type)) f(e); return e; },
    heard: (type: string) => heard.get(type) ?? [], click() { el.say('click'); }, focus() { focused = el; el.say('focusin'); },
    getContext: () => (pen ??= new Proxy({ canvas: el, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createPattern: () => ({}) } as any, { get: (all, name) => all[name] ?? (() => {}), set: () => true })),
  };
  let pen: any = null;
  return el;
}
beforeEach(() => {
  focused = null;
  vi.stubGlobal('document', { createElement: element, get activeElement() { return focused; } });
  vi.stubGlobal('devicePixelRatio', 1);
  vi.stubGlobal('addEventListener', () => {});
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => { vi.unstubAllGlobals(); });

function setup() {
  const mine: Record<Part, string[]> = { people: STARTERS.map(c => c.id), pieces: [...FIRST_PIECES] }, box = element('div'), canvas = element('canvas'), log: string[] = [], state = { me: 'fib' };
  const root = { innerHTML: '', querySelector: (s: string) => (s === 'canvas' ? canvas : box) };
  const collection = new Collection(root as never, {
    mine: part => mine[part], playing: () => state.me, onPlay: id => { state.me = id; log.push(`play ${id}`); }, calm: () => true, onBack: () => log.push('back'), onClose: () => log.push('close'),
  });
  mine.people.push('bug'); // joined while playing
  collection.show();
  const press = (...all: PadPress[]) => all.forEach(what => collection.press(what));
  const key = (code: string, more = {}) => focused.say('keydown', { code, key: code, ...more });
  const button = (id: string) => box.children.find((b: any) => b.dataset.id === id);
  return { collection, box, log, state, mine, press, key, button, at: () => focused.dataset.id as string };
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
    expect(at()).toBe('block.single');
    expect(log).toEqual([]);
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
