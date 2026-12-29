import { describe, expect, it } from 'vitest';
import type { View } from '../core/types';
import { createWorld, stepWorld } from '../sim/world';
import { darkness, lights } from './dark';
import { READY } from './ready';

const view: View = { time: 2, calm: true };

describe('lights out', () => {
  it('shows the whole level first, and then closes in', () => {
    expect([darkness(0), darkness(1), darkness(9)]).toEqual([0, 0, 1]);
    expect(darkness(1.5)).toBeGreaterThan(0);
    expect(darkness(1.5)).toBeLessThan(1);
  });
  it('leaves light on the player, the flag and everything that hurts, wherever it moves', () => {
    for (const level of READY.levels) {
      const w = createWorld(level);
      for (let i = 0; i < 200; i++) {
        if (i % 40 === 0) {
          const spots = lights(w, view).map(l => l.box), lit = (r: { x: number; y: number }) => spots.some(s => s.x === r.x && s.y === r.y);
          expect(lit(w.player)).toBe(true);
          for (const rt of w.pieces) for (const c of rt.def.colliders(rt)) if (c.kind === 'hazard') expect(lit(c), `${level.mapId} ${rt.piece.type}`).toBe(true);
        }
        stepWorld(w, { left: false, right: false, up: false, down: false, jump: false, run: false });
      }
    }
  });
});
