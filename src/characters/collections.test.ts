import { describe, expect, test } from 'vitest';
import { CREATURES } from '.';
import { collectionOf, COLLECTIONS } from './collections';

describe('Collections', () => {
  test('everybody is in exactly one', () => {
    const all = COLLECTIONS.flatMap(c => c.who);
    expect([...all].sort()).toEqual(CREATURES.map(c => c.id).sort());
    expect(new Set(all).size).toBe(all.length);
  });
  test('three to six belong together, under a short name of their own', () => {
    for (const { name, who } of COLLECTIONS) {
      expect(who.length, name).toBeGreaterThanOrEqual(3);
      expect(who.length, name).toBeLessThanOrEqual(6);
      expect(name.length, name).toBeLessThanOrEqual(16);
    }
    for (const key of ['id', 'name'] as const) expect(new Set(COLLECTIONS.map(c => c[key])).size).toBe(COLLECTIONS.length);
  });
  test('an animal and its odd versions stay together', () => {
    const pairs = [
      ['fib', 'daemon'], ['lag', 'fetch', 'pop'], ['null', 'retry', 'tty'], ['boot', 'freeze'], ['paste', 'wrap'], ['zip', 'zed'], ['lint', 'bare'],
      ['skew', 'trace'], ['clip', 'sprite'], ['rex', 'tar'], ['leak', 'phish'],
    ];
    for (const same of pairs) expect(new Set(same.map(id => collectionOf(id)?.id)).size, same.join(', ')).toBe(1);
  });
});
