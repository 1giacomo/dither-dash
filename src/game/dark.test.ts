import { describe, expect, it } from 'vitest';
import type { View } from '../core/types';
import { createWorld, stepWorld } from '../sim/world';
import { HEIGHT, WIDTH } from '../core/constants';
import { darkness, lights, shine } from './dark';
import { READY } from './ready';

const view: View = { time: 2, calm: true };

describe('lights out', () => {
  it('shows the whole level first, and then closes in', () => {
    expect([darkness(0), darkness(1), darkness(9)]).toEqual([0, 0, 1]);
    expect(darkness(1.5)).toBeGreaterThan(0);
    expect(darkness(1.5)).toBeLessThan(1);
  });
  it('is bright in the middle of a light, dark far away, and fades in between', () => {
    const light = [{ box: { x: 100, y: 100, w: 10, h: 14 }, reach: 40 }], at = (x: number, y: number) => shine(light)[y * WIDTH + x]!;
    const steps = [105, 160, 168, 400].map(x => at(x, 105));
    expect([...steps].sort((a, b) => b - a)).toEqual(steps);
    expect(new Set(steps).size).toBe(4);
    expect(steps[3]).toBe(0);
    expect(shine(light, WIDTH).every(step => step === steps[0])).toBe(true);
    // half outside the picture, and a brighter light next to a weaker one
    expect(shine([{ box: { x: -20, y: HEIGHT - 5, w: 10, h: 14 }, reach: 30 }])[(HEIGHT - 1) * WIDTH]).toBe(steps[0]);
    expect(shine([...light, { box: { x: 170, y: 100, w: 4, h: 4 }, reach: 5 }])[105 * WIDTH + 105]).toBe(steps[0]);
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
