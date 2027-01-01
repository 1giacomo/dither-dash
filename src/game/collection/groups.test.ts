import { describe, expect, it } from 'vitest';
import { CREATURES, STARTERS } from '../../characters';
import { COLLECTIONS } from '../../characters/collections';
import { FIRST_PIECES, PIECE_LEVELS, PIECE_SETS, Stock } from '../stock';
import { ABOUT, missing } from './about';
import { groupsOf, knownOf } from './groups';
import { WALLPAPER } from './house';
import { footOf, NARROW, wordsWide, wrap } from './look';

const first = STARTERS.map(c => c.id);

describe('what there is to see in the collection', () => {
  it('is only the first characters for whoever begins, and nothing hints at more', () => {
    expect(groupsOf('people', first)).toEqual([{ id: 'first', name: null, who: first }]);
    expect(knownOf('people', first)).toEqual(first);
  });
  it('is a whole collection as soon as one of it has come, with those who are missing', () => {
    const [rest, dogs, ...more] = groupsOf('people', [...first, 'lag']);
    expect(dogs).toEqual(COLLECTIONS.find(c => c.id === 'dogs'));
    // Fib is a fox: that is where Fib lives now
    expect(rest!.who).toEqual(first.filter(id => id !== 'fib'));
    expect(more).toEqual([]);
  });
  it('is every piece from the beginning, always in the same place: when they come is no secret', () => {
    const all = PIECE_SETS.map(({ id, name, types }) => ({ id, name, who: types }));
    for (const mine of [FIRST_PIECES, [...FIRST_PIECES, 'power.star', 'gadget.fan']]) expect(groupsOf('pieces', mine)).toEqual(all);
  });
  it('comes in the order in which it turned up', () => {
    const ids = (mine: string[]) => groupsOf('people', [...first, ...mine]).map(group => group.id);
    expect(ids(['bug', 'lag', 'alpha', 'zip'])).toEqual(['first', 'cold', 'dogs', 'burrow']);
    expect(ids(['lag', 'bug'])).toEqual(['first', 'dogs', 'cold']);
  });
  it('is everybody once in the end, and nobody is left over', () => {
    const everybody = CREATURES.map(c => c.id), stock = new Stock();
    expect(groupsOf('people', everybody).map(group => group.id).sort()).toEqual(COLLECTIONS.map(c => c.id).sort());
    expect(knownOf('people', everybody).sort()).toEqual([...everybody].sort());
    expect(knownOf('pieces', stock.mine()).sort()).toEqual([...stock.all].sort());
  });
  it('has a painted wall for every collection', () => {
    expect(Object.keys(WALLPAPER).sort()).toEqual(['first', ...COLLECTIONS.map(c => c.id)].sort());
  });
});

describe('the words about them', () => {
  const texts = [...Object.values(ABOUT.people), ...Object.values(ABOUT.pieces), missing('people', 'bug', 1), ...Object.keys(PIECE_LEVELS).map(id => missing('pieces', id, 999))];
  it('are there for everybody and everything, and for nobody else', () => {
    expect(Object.keys(ABOUT.people).sort()).toEqual(CREATURES.map(c => c.id).sort());
    expect(Object.keys(ABOUT.pieces).sort()).toEqual([...new Stock().all].sort());
  });
  it('fit below the building, also on a phone', () => {
    // the name takes 15 rows, and 12 are above it
    for (const w of [200, NARROW - 1, NARROW, 430]) for (const text of texts) expect(12 + 15 + wrap(text, wordsWide(w)).length * 8, text).toBeLessThanOrEqual(footOf(w) + 1);
  });
  it('are wrapped between words, and none is lost', () => {
    expect(wrap('one two three', 27)).toEqual(['one two', 'three']);
    expect(wrap('unbreakable', 8)).toEqual(['unbreakable']);
    for (const text of texts) expect(wrap(text, 184).join(' ')).toBe(text);
  });
});
