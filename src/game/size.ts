import { HEIGHT, WIDTH } from '../core/constants';

/** Smaller than this, nobody can play anyway. */
const LEAST = 0.25;
/** So much of what lies below the level a tall window shows at most, in px of the level. */
export const DEEPEST = HEIGHT / 2;

/** How the picture lies in the window. */
export interface Fit {
  /** Screen pixels for one pixel of the level. */
  scale: number;
  /** Where the picture ends, in px of the level: HEIGHT, or more in a tall window. */
  bottom: number;
  /** Its top left corner, in screen pixels. */
  x: number; y: number;
}

/**
 * The level is as big as the window allows, always whole, and always the same
 * for everybody. A window taller than that shows more of what lies below:
 * deeper void, thicker ground. Only what is much too wide or too tall stays dark.
 */
export function fitLevel(width: number, height: number): Fit {
  const scale = Math.max(LEAST, Math.min(width / WIDTH, height / HEIGHT));
  const bottom = HEIGHT + Math.max(0, Math.min(DEEPEST, Math.ceil(height / scale - HEIGHT - 1e-6)));
  return { scale, bottom, x: Math.round((width - WIDTH * scale) / 2), y: Math.max(0, Math.round((height - bottom * scale) / 2)) };
}
