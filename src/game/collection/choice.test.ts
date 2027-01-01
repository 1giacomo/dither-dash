import { describe, expect, it } from 'vitest';
import { STARTERS } from '../../characters';
import { FIRST_PIECES } from '../stock';
import { Choice } from './choice';
import type { Part } from './groups';
import type { Spot } from './plan';

function setup() {
  const mine: Record<Part, string[]> = { people: STARTERS.map(c => c.id), pieces: [...FIRST_PIECES] }, choice = new Choice(part => mine[part]);
  choice.begin('fib');
  /** All of them in one row. */
  const row = (): Spot[] => choice.groups.flatMap(group => group.who).map((id, i) => ({ id, x: i * 20, y: 0, w: 20, h: 50 }));
  return { mine, choice, row };
}

describe('what is chosen in the collection', () => {
  it('is whoever one plays as, or whatever came since the last time', () => {
    const { mine, choice } = setup();
    expect([choice.part, choice.id]).toEqual(['people', 'fib']);
    choice.begin('moss');
    expect(choice.id).toBe('moss');
    mine.pieces.push('gadget.fan');
    choice.begin('moss');
    expect([choice.part, choice.id, choice.group.id]).toEqual(['pieces', 'gadget.fan', 'air']);
    mine.people.push('bug');
    choice.begin('moss');
    expect([choice.part, choice.id]).toEqual(['people', 'bug']);
    // seen already
    choice.begin('moss');
    expect([choice.part, choice.id]).toEqual(['people', 'moss']);
    // and it stays with the part one saw last
    choice.show('pieces');
    choice.begin('moss');
    expect([choice.part, choice.id]).toEqual(['pieces', 'gadget.fan']);
  });
  it('can be somebody who is missing', () => {
    const { mine, choice } = setup();
    mine.people.push('bug');
    choice.pick('alpha');
    expect([choice.id, choice.has('alpha'), choice.has('bug')]).toEqual(['alpha', false, true]);
  });
  it('is the first one again when it is not in sight any more', () => {
    const { mine, choice } = setup();
    mine.people.push('bug');
    choice.pick('bug');
    mine.people.pop();
    expect(choice.id).toBe('fib');
  });
  it('moves with the arrows, and up from there to the names of the two parts', () => {
    const { choice, row } = setup();
    choice.go('right', row());
    expect(choice.id).toBe('moss');
    choice.go('up', row());
    expect([choice.onTabs, choice.id]).toEqual([true, 'moss']);
    choice.go('right', row());
    expect([choice.part, choice.id]).toEqual(['pieces', 'gadget.trampoline']);
    choice.go('down', row());
    expect(choice.onTabs).toBe(false);
    choice.go('right', row()); // also to one that is still to come
    expect([choice.id, choice.has(choice.id)]).toEqual(['gadget.ice', false]);
    // each part remembers its own
    choice.show('people');
    expect(choice.id).toBe('moss');
  });
});
