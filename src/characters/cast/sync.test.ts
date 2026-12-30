import { expect, it } from 'vitest';
import type { PlayerState } from '../../core/types';
import { createPlayer } from '../../sim/world';
import { bodyOf, FRONT, FRONT_ABOVE } from '../creature';
import { poseOf } from '../pose';
import { sync } from './sync';

const STATES: Record<string, Partial<PlayerState>> = {
  idle: {}, walk: { vx: 96 }, run: { vx: 152, running: true }, jump: { vy: -200, grounded: false }, fall: { vy: 200, grounded: false },
  slide: { vy: 60, grounded: false, wall: 1, sliding: true },
};

/** Whatever is too far ahead gets cut off, and half a ball looks like a mistake. */
it('keeps its ball whole, however early it is', () => {
  const lost: string[] = [];
  for (const [move, over] of Object.entries(STATES)) for (const glitch of [0.2, 0.35, 0.7, 1]) for (let i = 0; i < 90; i++) {
    const time = i * 0.137;
    bodyOf(sync, poseOf({ ...createPlayer({ x: 0, y: 0 }), grounded: true, ...over, x: i }, { time, calm: false }, sync.legs, sync.offset, { glitch }))
      .each((x, y) => { if (x > (y < 0 ? FRONT_ABOVE : FRONT)) lost.push(`${move} at ${time.toFixed(2)}, glitch ${glitch}: ${x},${y}`); });
  }
  expect(lost).toEqual([]);
});
