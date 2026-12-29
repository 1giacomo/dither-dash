import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHARACTERS, STARTERS } from '../characters';
import { Roster } from './roster';

const ids = (list: readonly { id: string }[]) => list.map(c => c.id);

describe('roster', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('is remembered by the browser, and works in one that does not remember', async () => {
    const memory: Record<string, string> = {};
    const open = async () => { vi.resetModules(); return (await import('./roster')).roster; };
    vi.stubGlobal('localStorage', { getItem: (k: string) => memory[k] ?? null, setItem: (k: string, v: string) => { memory[k] = v; } });
    (await open()).unlock('bug');
    expect((await open()).has('bug')).toBe(true);
    const refuse = () => { throw new Error('private window'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
    const roster = await open();
    expect([roster.has('bug'), roster.unlock('bug'), roster.has('bug')]).toEqual([false, true, true]);
  });
  it('begins with the six starters, who come first of all', () => {
    const roster = new Roster();
    expect(ids(roster.mine())).toEqual(ids(STARTERS));
    expect(ids(roster.all).slice(0, 6)).toEqual(ids(STARTERS));
    expect(ids(roster.all)).toEqual(ids(CHARACTERS));
  });
  it('lets somebody join once, tells everybody who listens, and remembers it', () => {
    const kept: string[][] = [];
    let heard = 0;
    const roster = new Roster(undefined, joined => kept.push(joined)), stop = roster.onChange(() => heard++);
    expect(roster.has('zed')).toBe(false);
    expect(roster.unlock('zed')).toBe(true);
    expect(roster.unlock('bug')).toBe(true);
    expect([roster.unlock('zed'), roster.unlock('fib'), roster.unlock('nobody')]).toEqual([false, false, false]);
    expect(ids(roster.mine()).slice(6)).toEqual(['zed', 'bug']);
    expect([heard, kept]).toEqual([2, [['zed'], ['zed', 'bug']]]);
    stop();
    roster.unlock('clip');
    expect(heard).toBe(2);
    expect(ids(new Roster(kept.at(-1)).mine()).slice(6)).toEqual(['zed', 'bug', 'clip']);
  });
  it('copes with whatever was stored', () => {
    for (const junk of [null, 5, 'bug', {}, [null, 3, 'gone', 'fib', {}]]) expect(ids(new Roster(junk).mine())).toEqual(ids(STARTERS));
    expect(ids(new Roster(['bug', 'gone', 'bug']).mine()).slice(6)).toEqual(['bug']);
  });
  it('gets everybody, and nobody', () => {
    const roster = new Roster(['zed']);
    roster.everybody();
    expect(ids(roster.mine()).sort()).toEqual(ids(CHARACTERS).sort());
    expect(roster.mine()[6]!.id).toBe('zed');
    roster.nobody();
    expect(ids(roster.mine())).toEqual(ids(STARTERS));
  });
});
