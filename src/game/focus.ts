import type { Rect } from '../core/types';
import type { Direction } from '../motion/gamepad';

/**
 * Which of these boxes comes next in a direction, as an index, or −1. Left and
 * right stay in the row. Up and down go to the next row, as straight as they can.
 */
export function nextTo(way: Direction, from: Rect, boxes: readonly Rect[]): number {
  const flat = way === 'left' || way === 'right', sign = way === 'right' || way === 'down' ? 1 : -1;
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    const [a0, a1, b0, b1] = flat ? [from.x, from.x + from.w, b.x, b.x + b.w] : [from.y, from.y + from.h, b.y, b.y + b.h];
    const [c0, c1, d0, d1] = flat ? [from.y, from.y + from.h, b.y, b.y + b.h] : [from.x, from.x + from.w, b.x, b.x + b.w];
    const ahead = sign > 0 ? b0 - a1 : a0 - b1, aside = Math.max(0, d0 - c1, c0 - d1);
    // boxes may touch or overlap by a hair, but the one we are on is not ahead of itself
    if (ahead < -1 || (flat && aside > 0)) return;
    const cost = ahead + 2 * aside + 0.05 * Math.abs(d0 + d1 - c0 - c1);
    if (cost < least) { least = cost; best = i; }
  });
  return best;
}
