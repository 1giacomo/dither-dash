import { HEIGHT, WIDTH } from '../core/constants';

/** Smaller than this, nobody can play anyway. */
const LEAST = 0.25;

/**
 * How many screen pixels one pixel of the level gets: the biggest whole number
 * that fits. Where not even one does, a part of one, because seeing all of the
 * level matters more than even pixels.
 */
export function levelScale(width: number, height: number, dpr: number): number {
  const fits = Math.min(width / WIDTH, height / HEIGHT) * dpr;
  return fits >= 1 ? Math.floor(fits) : Math.max(LEAST, fits);
}
