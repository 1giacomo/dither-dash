import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetPrizes, onPrize, prizeCount, winPrize } from './prizes';

describe('prizes', () => {
  beforeEach(() => forgetPrizes());
  afterEach(() => { vi.unstubAllGlobals(); forgetPrizes(); });

  it('are counted, remembered and announced', () => {
    const store = new Map<string, string>([['dither-dash', '{"character":"moss"}']]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    const heard: string[] = [], stop = onPrize(p => heard.push(p));
    winPrize('golden'); winPrize('golden'); stop(); winPrize('stubborn');
    expect(heard).toEqual(['golden', 'golden']);
    forgetPrizes();
    expect([prizeCount('golden'), prizeCount('stubborn'), prizeCount('broken')]).toEqual([2, 1, 0]);
    expect(JSON.parse(store.get('dither-dash')!).character).toBe('moss');
  });
  it('count without storage too, for as long as the page is open', () => {
    vi.stubGlobal('localStorage', { getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } });
    winPrize('stubborn');
    expect(prizeCount('stubborn')).toBe(1);
  });
  it('ignore nonsense in the storage', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{"prizes":{"golden":"many","stubborn":-4}}', setItem: () => {} });
    expect([prizeCount('golden'), prizeCount('stubborn')]).toEqual([0, 0]);
  });
});
