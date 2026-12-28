import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { ease, paint, px, slip, trouble, type G } from './paint';

/** T.sky: night, plum, crimson. Crimson is for lonely pixels only: a crimson line would look like danger. */
const SUN = { x: 316, y: 186, r: 62 }, HORIZON = 224;

/** A low sun, cut into slices by the haze over the horizon. */
export const backdrop = (g: G): void => paint(g, T.sky, (x, y) => {
  const far = Math.hypot(x - SUN.x, y - SUN.y);
  if (y > HORIZON) { // its reflection, broken up by the water
    const wide = 58 * (1 - (y - HORIZON) / 90) * (0.5 + noise(y >> 1, 4));
    return Math.abs(x - SUN.x) < wide && y % 4 < 2 ? 0.55 : 0.1;
  }
  const slice = y > SUN.y - 18 && (y - SUN.y + 18) % 11 < (y - SUN.y + 30) / 11;
  if (far < SUN.r && !slice) return 0.42 + 0.4 * ease(-62, 40, y - SUN.y);
  const star = noise(x + 3, y + 11) < 0.0012 * ease(190, 40, y) ? 0.5 + noise(y, x) : 0;
  return 0.34 * ease(270, 60, far) + star;
});

/** Light glitters on the water, and now and then the sun loses a slice. */
export function scene(g: G, { time, calm }: View): void {
  for (let i = 0; i < 8; i++) {
    const beat = calm ? 0 : Math.floor(time * 1.8 + i * 0.37), wide = 8 + noise(i, beat) * 40;
    px(g, T.sky[1], SUN.x - wide / 2 + (noise(i + 9, beat) - 0.5) * 44, HORIZON + 4 + i * 5, wide, 1);
  }
  const t = calm ? null : trouble(time, 7, 0.35, 3);
  if (t !== null) for (let i = 0; i < 4; i++) {
    slip(g, 236, 130 + Math.floor(noise(t, i) * 90), 160, 2 + Math.floor(noise(t, i + 4) * 6), (noise(t, i + 8) - 0.5) * 30);
  }
}
