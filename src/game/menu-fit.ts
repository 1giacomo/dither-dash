import { HIGH } from '../characters/select';

/** CSS pixels for a pixel of the chosen character: not more, not less, and what the others get of it. */
const MOST = 20, LEAST = 2, OTHERS = 0.45;
/** The window is at least this many of those pixels wide, so that its neighbours peek in. */
const ACROSS = 45;

/** CSS pixels for one pixel of the chosen character, and of its neighbours. */
export interface MenuSizes { big: number; small: number }

/** How big they get in this much room. Always whole screen pixels. */
export function menuSizes(width: number, room: number, dpr: number): MenuSizes {
  const whole = (size: number) => Math.max(1, Math.floor(size * dpr + 1e-6)) / dpr;
  const big = whole(Math.max(LEAST, Math.min(MOST, width / ACROSS, room / HIGH)));
  return { big, small: whole(big * OTHERS) };
}

/** CSS pixels for one pixel of a picture that should be as big as there is room, in whole screen pixels. */
export const pictureSize = (width: number, room: number, picture: { w: number; h: number }, dpr: number): number =>
  Math.max(1, Math.floor(Math.min(BIGGEST, width / picture.w, room / picture.h) * dpr + 1e-6)) / dpr;
/** A picture with small letters does not get better than this. */
const BIGGEST = 5;
