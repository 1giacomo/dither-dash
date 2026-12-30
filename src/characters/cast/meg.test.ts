import { expect, it } from 'vitest';
import type { PlayerState } from '../../core/types';
import { createPlayer } from '../../sim/world';
import { bodyOf } from '../creature';
import { poseOf } from '../pose';
import { meg } from './meg';

const STATES: Partial<PlayerState>[] = [
  {}, { vy: -200, grounded: false }, { vy: 200, grounded: false }, { vy: 60, grounded: false, wall: 1, sliding: true }, { finished: true },
];

/** Its trunk once came back in behind it, and looked like a piece of somebody else. */
it('keeps its trunk, however much it glitches', () => {
  for (const over of STATES) for (const glitch of [0.2, 0.5, 1]) for (let time = 0; time < 12; time += 0.21) {
    const left = new Set<string>();
    bodyOf(meg, poseOf({ ...createPlayer({ x: 0, y: 0 }), grounded: true, ...over }, { time, calm: false }, meg.legs, meg.offset, { glitch })).each((x, y) => left.add(`${x},${y}`));
    const next = [[...left][0]!];
    left.delete(next[0]!);
    for (let at = next.pop(); at; at = next.pop()) {
      const [x, y] = at.split(',').map(Number) as [number, number];
      for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) if (left.delete(`${x + dx},${y + dy}`)) next.push(`${x + dx},${y + dy}`);
    }
    expect([...left], `${JSON.stringify(over)} at ${time.toFixed(2)}, glitch ${glitch}`).toEqual([]);
  }
});
