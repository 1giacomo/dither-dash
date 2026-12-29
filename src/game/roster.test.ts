import { afterEach, describe, expect, it, vi } from 'vitest';

/** A browser that remembers, freshly opened each time. */
async function open(memory: Record<string, string>) {
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => memory[k] ?? null, setItem: (k: string, v: string) => { memory[k] = v; } });
  return (await import('./roster')).roster;
}

describe('the characters one can be', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('begin with six', async () => {
    expect((await open({})).mine().map(c => c.id)).toEqual(['fib', 'moss', 'echo', 'blip', 'spike', 'raw']);
  });
  it('are not joined by somebody nobody knows, or twice', async () => {
    const memory = {}, roster = await open(memory);
    let told = 0;
    roster.onChange(() => told++);
    expect([roster.unlock('fib'), roster.unlock('nobody'), told]).toEqual([false, false, 0]);
    expect(memory).toEqual({});
  });
});
