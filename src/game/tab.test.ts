import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterDef } from '../core/types';
import { Tab } from './tab';

const who = (id: string) => ({ id }) as CharacterDef;

function tab(calm = false) {
  const seen: string[] = [];
  const doc = { hidden: false, heard: () => {}, addEventListener(_: string, f: () => void) { doc.heard = f; } };
  const t = new Tab(doc as unknown as Document, (c, sleeping, up) => seen.push(`${c.id}${sleeping ? ' asleep' : ''}${up ? ` up ${up}` : ''}`), () => calm);
  return { t, seen, look: (away: boolean) => { doc.hidden = away; doc.heard(); } };
}

describe('the character in the browser tab', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('is painted once for each character', () => {
    const { t, seen } = tab();
    t.show(who('fib')); t.show(who('fib')); t.show(who('moss'));
    expect(seen).toEqual(['fib', 'moss']);
  });
  it('sleeps while nobody looks, jumps once when they are back, and then stands still', () => {
    const { t, seen, look } = tab();
    t.show(who('fib')); look(true);
    expect(seen.at(-1)).toBe('fib asleep');
    look(false);
    vi.advanceTimersByTime(5000);
    expect(seen.some(s => s.includes('up'))).toBe(true);
    expect(seen.at(-1)).toBe('fib');
    expect(seen.length).toBeLessThan(12);
  });
  it('does not jump for whoever asked for less motion, or after they left again', () => {
    const calm = tab(true);
    calm.t.show(who('fib')); calm.look(true); calm.look(false);
    vi.advanceTimersByTime(2000);
    expect(calm.seen).toEqual(['fib', 'fib asleep', 'fib']);
    const { t, seen, look } = tab();
    t.show(who('fib')); look(true); look(false); look(true);
    vi.advanceTimersByTime(2000);
    expect(seen.at(-1)).toBe('fib asleep');
  });
});
