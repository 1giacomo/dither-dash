import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAPS } from '../maps';
import { evolve, generate, solve } from './index';
import type { Question } from './async';

const options = { map: MAPS[0]!, seed: 5, difficulty: 0.3 };
/** A fresh copy, because the worker is started once and kept. */
const fresh = async () => { vi.resetModules(); return import('./async'); };
afterEach(() => { vi.unstubAllGlobals(); });

describe('the async versions', () => {
  it('do the work right here when there are no workers', async () => {
    const { generateAsync, evolveAsync, solveAsync } = await fresh();
    const level = await generateAsync(options);
    expect(level).toEqual(generate(options));
    expect(await evolveAsync(level, 'harder', 2)).toEqual(evolve(level, 'harder', 2));
    expect(await solveAsync(level)).toEqual(solve(level));
  });
  it('get the same from a worker', async () => {
    const scope = { onmessage: null as null | ((e: { data: unknown }) => void), postMessage: (_: unknown) => {} };
    const asked: Question[] = [];
    vi.stubGlobal('Worker', class {
      onmessage: ((e: { data: unknown }) => void) | null = null;
      constructor() { scope.postMessage = a => queueMicrotask(() => this.onmessage?.({ data: structuredClone(a) })); }
      postMessage(q: Question) { asked.push(q); queueMicrotask(() => scope.onmessage!({ data: structuredClone(q) })); }
      terminate() {}
    });
    vi.stubGlobal('onmessage', null);
    vi.stubGlobal('postMessage', (a: unknown) => scope.postMessage(a));
    const { generateAsync, solveAsync } = await fresh();
    await import('./worker');
    scope.onmessage = (globalThis as any).onmessage;
    const [a, b] = await Promise.all([generateAsync(options), generateAsync({ ...options, seed: 6 })]);
    expect(a).toEqual(generate(options));
    expect(b).toEqual(generate({ ...options, seed: 6 }));
    expect(asked).toHaveLength(2);
    await expect(solveAsync({ ...a, mapId: 'nowhere' })).rejects.toThrow('nowhere');
  });
  it('carry on here when the worker breaks', async () => {
    vi.stubGlobal('Worker', class {
      onerror: (() => void) | null = null;
      postMessage() { queueMicrotask(() => this.onerror?.()); }
      terminate() {}
    });
    const { generateAsync } = await fresh();
    expect(await generateAsync(options)).toEqual(generate(options));
  });
});
