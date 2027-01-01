import { describe, expect, it, vi } from 'vitest';
import { PLAYER_H } from '../core/constants';
import { createWorld } from '../sim/world';
import { meterRoom } from '../pieces/powers/aura';
import { JETPACK } from '../pieces/powers/kinds';
import { Hints, SHOWN, type Situation } from './hints';
import { overHead } from './hold';
import { READY } from './ready';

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
  it('mention building when the very first piece has come, after everything that is more urgent', () => {
    const { watch, announce } = watching(), toTry = 'Platform';
    expect(watch(60, { ...calm, toTry })).toBe('build');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(watch(1, { ...calm, toTry, offer: 1 })).toBe('help');
    expect(watch(1, { offer: 1, stuck: true, toTry })).toBe('restart');
    expect(watch(SHOWN, { ...calm, toTry, offer: 1 })).toBe('build');
    expect(watch(1, calm)).toBeNull();
  });
  it('say how to do without the flag the game has put down, as long as one stands there', () => {
    const { watch } = watching();
    expect(watch(1, { ...calm, given: true })).toBe('practice');
    expect(watch(1, { ...calm, given: true, offer: 1 })).toBe('help');
    expect(watch(1, calm)).toBeNull();
  });
  it('say once which key the practice flag has, and help waits for that long', () => {
    const { watch } = watching();
    expect(watch(SHOWN, { ...calm, flag: true, offer: 1 })).toBe('practice');
    expect(watch(SHOWN / 2, { ...calm, offer: 1 })).toBe('help');
    expect(watch(SHOWN, { ...calm, offer: 1 })).toBeNull();
  });
  it('stand clear of the bar of a power-up, above it or below it', () => {
    const { player } = createWorld(READY.levels[0]!);
    expect(meterRoom(player)).toBe(0);
    Object.assign(player, { y: 200, power: JETPACK, powerLeft: 1, powerFull: 2 });
    const room = meterRoom(player), h = 19;
    expect(room).toBeGreaterThan(8);
    expect(overHead(player, 60, h, room).y + h).toBeLessThan(200 - room);
    player.y = 20;
    expect(overHead(player, 60, h, room).y).toBeGreaterThan(20 + PLAYER_H + 8);
  });
});
