import { HEIGHT, WIDTH } from '../core/constants';
import { HIGH } from '../characters/select';
import { SHRINK } from '../maps/picture';

/** How much of the window's width the picture of a map takes at most, so that its neighbours peek in. */
const ACROSS = 0.84;
/** Its share of the height that is there for it and the characters together. */
const SHARE = 0.62;
/** CSS pixels for a pixel of the chosen character: not more, not less, and what the others get of it. */
const MOST = 9, LEAST = 2, OTHERS = 0.45;

/** CSS pixels for one pixel of a map's picture, of the chosen character, and of its neighbours. */
export interface MenuSizes { map: number; big: number; small: number }

/** How big everything gets in this much room, a picture with its frame. Always whole screen pixels. */
export function menuSizes(width: number, room: number, dpr: number): MenuSizes {
  const whole = (size: number) => Math.max(1, Math.floor(size * dpr + 1e-6)) / dpr;
  const map = whole(Math.min((width * ACROSS * SHRINK) / WIDTH, (room * SHARE * SHRINK) / HEIGHT));
  const big = whole(Math.max(LEAST, Math.min(MOST, width / 45, (room - (HEIGHT / SHRINK + 2) * map) / HIGH)));
  return { map, big, small: whole(big * OTHERS) };
}
