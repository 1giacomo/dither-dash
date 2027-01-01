import { describe, expect, it, vi } from 'vitest';
import { Hints, SHOWN, type Situation } from './hints';

const calm: Situation = { offer: 0, stuck: false };
/** One picture after the other. */
function watching() {
  const announce = vi.fn(), hints = new Hints(announce);
  let time = 0;
  const watch = (seconds: number, now: Situation | null) => { for (let i = 0; i < seconds * 10; i++) hints.look(now, time += 0.1); return hints.shows; };
  return { watch, announce };
}

describe('the hints over the player', () => {
  it('are not there while there is nothing to say', () => {
    const { watch, announce } = watching();
    expect([watch(1, null), watch(60, calm), announce.mock.calls.length]).toEqual([null, null, 0]);
  });
  it('say when help is offered, for a while, and again only when it is offered again', () => {
    const { watch, announce } = watching();
    watch(1, calm);
    expect(watch(SHOWN - 1, { ...calm, offer: 1 })).toBe('help');
    expect(watch(2, { ...calm, offer: 1 })).toBeNull();
    watch(1, calm); // the flag is down for a moment
    expect(watch(1, { ...calm, offer: 1 })).toBeNull();
    expect(watch(1, { ...calm, offer: 2 })).toBe('help');
    expect(announce).toHaveBeenCalledTimes(2);
  });
  it('go as soon as it was taken or refused', () => {
    const { watch } = watching();
    watch(1, { ...calm, offer: 1 });
    expect(watch(0.1, calm)).toBeNull();
  });
  it('wait for whoever opens the menu', () => {
    const { watch } = watching();
    watch(1, { ...calm, offer: 1 });
    expect(watch(60, null)).toBeNull();
    expect(watch(1, { ...calm, offer: 1 })).toBe('help');
  });
  it('tell somebody who is stuck to start again, for as long as they are, and that comes first', () => {
    const { watch } = watching();
    expect(watch(60, { offer: 1, stuck: true })).toBe('restart');
    expect(watch(1, calm)).toBeNull();
  });
});
