import type { View } from '../core/types';
import { COLOR } from '../design/palette';
import { drawText } from '../design/text';
import { T } from '../design/theme';
import { frameOf, still, type Creature } from './creature';

/** Seconds a z takes from the head up to where it is gone. */
const RISE = 2.4;

/**
 * Asleep: eyes shut, a little flatter, breathing slowly, with three z rising
 * from the head. Calm: the same, but nothing moves. (x, y) as in PlayerState.
 */
export function drawSleepOf(g: CanvasRenderingContext2D, c: Creature, x: number, y: number, facing: 1 | -1, view: View): void {
  const left = Math.round(x), top = Math.round(y), t = view.time + c.offset;
  const breath = !view.calm && t % 3 > 1.7 ? 0 : -1;
  frameOf(c, still(c, 'idle', { blink: true, stretch: breath })).paint(g, left, top, facing, c);
  for (let i = 0; i < 3; i++) {
    const u = view.calm ? 0.2 + i * 0.3 : (t / RISE + i / 3) % 1;
    if (u > 0.92) continue;
    const zx = left + 9 + Math.round(u * 7 + (view.calm ? 0 : Math.sin(u * 9) * 1.5)), zy = top - 8 - Math.round(u * 15), scale = u > 0.6 ? 2 : 1;
    // a dark rim, so that they can be read in front of a bright sky as well
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawText(g, 'z', zx + dx, zy + dy, T.outline, scale);
    drawText(g, 'z', zx, zy, COLOR.ink, scale);
  }
}
