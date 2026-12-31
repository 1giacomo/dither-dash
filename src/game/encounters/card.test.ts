import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STRANGERS } from '../../characters';
import { capsFor } from '../controls';
import { Card, STAYS } from './card';

/** A picture of a key needs a canvas. Here its name is enough. */
vi.mock('../../design/caps', async original => ({ ...await original<object>(), capElement: (name: string) => ({ name }) }));

const bug = STRANGERS.common[0];
/** Just enough page: elements are made when somebody asks for them. */
function page() {
  const g = new Proxy({}, { get: () => () => {}, set: () => true });
  const element = (): any => {
    const parts = new Map<string, any>();
    return { hidden: true, textContent: '', getContext: () => g, replaceChildren(...now: any[]) { this.children = now; }, addEventListener(type: string, f: () => void) { this[type] = f; },
      querySelector: (s: string) => parts.get(s) ?? (parts.set(s, element()), parts.get(s)) };
  };
  return element();
}
let next: ((now: number) => void) | null, now: number;
const run = (seconds: number) => { for (let i = 0; i < seconds * 20 && next; i++) { const f = next; next = null; now += 50; f(now); } };
beforeEach(() => {
  now = 0; next = null;
  vi.stubGlobal('requestAnimationFrame', (f: typeof next) => { next = f; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => { next = null; });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function setup() {
  const root = page(), played: string[] = [], state = { paused: false };
  const card = new Card(root, { onPlay: who => played.push(who.id), paused: () => state.paused, calm: () => true });
  return { card, played, state, box: root.querySelector('.joined'), button: root.querySelector('button') };
}

describe('the card of somebody new', () => {
  it('says who it is, and goes away by itself', () => {
    const { card, played, box } = setup();
    expect(card.accept()).toBe(false);
    card.show(bug);
    expect([card.open, box.hidden, box.querySelector('p').textContent, box.querySelector('span').textContent]).toEqual([true, false, 'Bug joins you', 'Play as Bug']);
    run(STAYS - 1);
    expect(card.open).toBe(true);
    run(2);
    expect([card.open, box.hidden, played, next]).toEqual([false, true, [], null]);
    expect(card.accept()).toBe(false);
  });
  it('does not run out while the game stands still', () => {
    const { card, state } = setup();
    card.show(bug);
    state.paused = true;
    run(STAYS * 3);
    expect(card.open).toBe(true);
    state.paused = false;
    run(STAYS + 1);
    expect(card.open).toBe(false);
  });
  it('lets one play as them, once, by key or by click', () => {
    const { card, played, button } = setup();
    card.show(bug);
    expect([card.accept(), card.accept(), card.open]).toEqual([true, false, false]);
    card.show(bug);
    button.click();
    expect([played, card.open]).toEqual([['bug', 'bug'], false]);
  });
  it('shows the button of the gamepad in hand', () => {
    const { card, box } = setup(), sign = () => box.querySelector('i').children.map((c: { name: string }) => c.name);
    card.show(bug);
    expect(sign()).toEqual(['Enter']);
    card.help('Xbox Wireless Controller');
    expect(sign()).toEqual(capsFor('answer', 'Xbox Wireless Controller').slice(0, 1));
    card.help(null);
    expect(sign()).toEqual(['Enter']);
    expect([card.decline(), card.open, card.decline()]).toEqual([true, false, false]);
  });
});
