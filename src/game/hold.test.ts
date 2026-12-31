import { describe, expect, it } from 'vitest';
import { Hold, LONG } from './hold';

function key() {
  const it = { now: 0, down: false, did: [] as string[] };
  const hold = new Hold({ short: () => it.did.push('short'), long: () => it.did.push('long') }, () => it.now);
  const wait = (seconds: number) => { for (let t = 0; t < seconds; t += 1 / 60) { it.now += 1 / 60; hold.look(); } };
  return { it, hold, wait, press() { it.down = true; hold.begin(() => it.down); }, letGo() { it.down = false; hold.look(); } };
}

describe('a key for two things', () => {
  it('does the short one when it is let go, not before', () => {
    const { it: k, wait, press, letGo } = key();
    press(); wait(LONG * 0.6);
    expect(k.did).toEqual([]);
    letGo(); wait(1);
    expect(k.did).toEqual(['short']);
  });
  it('sees a tap that began and ended between two pictures', () => {
    const { it: k, press, letGo } = key();
    press(); letGo();
    expect(k.did).toEqual(['short']);
  });
  it('does the long one as soon as the time is up, once, and nothing more when it is let go', () => {
    const { it: k, wait, press, letGo } = key();
    press(); wait(LONG + 0.05);
    expect(k.did).toEqual(['long']);
    wait(3); letGo();
    expect(k.did).toEqual(['long']);
    press(); letGo();
    expect(k.did).toEqual(['long', 'short']);
  });
  it('does nothing when something else comes in front', () => {
    const { it: k, hold, wait, press, letGo } = key();
    press(); wait(0.2); hold.cancel(); letGo(); wait(1);
    expect([k.did, hold.far]).toEqual([[], null]);
  });
  it('shows how far it is, but not for a short press', () => {
    const { hold, wait, press, letGo } = key(), seen: (number | null)[] = [];
    press();
    for (const s of [0.05, 0.1, 0.1, 0.1]) { wait(s); seen.push(hold.far); }
    expect(seen[0]).toBeNull();
    const filled = seen.slice(1) as number[];
    expect(filled.every((v, i) => v > 0 && v < 1 && (!i || v > filled[i - 1]!)), String(filled)).toBe(true);
    letGo();
    expect(hold.far).toBeNull();
  });
});
