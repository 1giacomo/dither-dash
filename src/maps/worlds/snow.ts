import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { dots, ease, once, paint, px, slip, soft, sprite, trouble, wrap, type G } from './paint';

/** T.sky: high sky, sky, pale sky, first sun, far rock, near rock and trees, snow. */
type Sky = [string, string, string, string, string, string, string];

/** Mountains, the last one in front. `peaks` are [x, height of the top, how wide it spreads]. */
function range(g: G, peaks: readonly (readonly [number, number, number])[], rock: readonly [string, string], haze: string, snow: string, line: number): void {
  for (const [peak, top, w] of peaks) {
    const half = ((288 - top) / 150) * w;
    // the ridge line is the same for a whole column: work it out once
    const ridge = Array.from({ length: Math.ceil(half * 2) }, (_, i) => {
      const x = i + Math.round(peak - half);
      return top + (Math.abs(x - peak) / w) * 150 + (soft(x / 9, peak) - 0.5) * 12 + (soft(x / 3, peak + 1) - 0.5) * 4;
    });
    const white = ridge.map((_, i) => line + (soft(i / 5, peak + 4) - 0.5) * 34);
    const spur = Array.from({ length: 288 }, (_, y) => (soft(y / 8, peak + 2) - 0.5) * 22);
    paint(g, [...rock, haze, snow], (x, y) => {
      const i = x - Math.round(peak - half);
      if (y < ridge[i]!) return null;
      const shade = x > peak + spur[y]!;
      if (y < white[i]! + (shade ? -14 : 8)) return shade && everyOther(x, y) ? 2 : 3;
      return y > 205 && noise(x, y) < ease(205, 285, y) * 0.7 ? 2 : shade ? 1 : 0.12;
    }, { x: peak - half, y: top - 10, w: half * 2, h: 298 - top });
  }
}
/** Snow in the shade: every second pixel. */
const everyOther = (x: number, y: number): boolean => (x + y) % 2 === 0;

export function backdrop(g: G): void {
  const [high, sky, pale, sun, far, near, white] = T.sky as readonly string[] as Sky;
  paint(g, [high, sky, pale, sun], (_, y) => 3 * ease(-50, 210, y));
  paint(g, [null, white], (x, y) => { const d = Math.hypot(x - 92, y - 84); return d < 15 ? 1 : 0.55 * ease(70, 15, d); });
  range(g, [[330, 118, 130], [40, 126, 120], [470, 110, 120], [176, 104, 130]], [pale, sky], pale, white, 134);
  range(g, [[392, 132, 120], [252, 84, 150], [116, 150, 130]], [high, far], sky, white, 150);
  // two rows of firs, with snow on their branches
  for (let row = 0; row < 2; row++) for (let i = 0; i < 30 - row * 8; i++) {
    const tall = 20 + row * 12 + noise(i, row + 30) * 16, x = i * (18 + row * 6) + noise(i, row + 31) * 10, base = 262 + row * 14;
    for (let j = 0; j < tall; j++) {
      const w = 1 + (j / tall) * tall * 0.42 * (0.55 + (j % 7) / 14), y = base - tall + j;
      px(g, row ? near : far, x - w / 2, y, w, 1);
      if (j % 7 < 2 && j > 3) px(g, j % 7 ? pale : white, x - w / 2, y, w * 0.45, 1);
    }
  }
  paint(g, [white, pale, sky], (x, y) => (y < 254 + Math.sin(x / 46) * 4 + Math.sin(x / 17) * 1.5 ? null : 0.2 + ease(250, 288, y)), { x: 0, y: 246, w: 512, h: 42 });
}

const cabin = once(() => sprite(26, 30, g => {
  const [, , pale, sun, , near] = T.sky as readonly string[] as Sky;
  px(g, near, 12, 0, 2, 12);
  px(g, near, 0, 10, 26, 18);
  px(g, '#b5743c', 1, 11, 24, 16);
  px(g, near, 3, 13, 20, 8);
  px(g, sun, 4, 14, 8, 6);
  px(g, sun, 14, 14, 8, 6);
  px(g, pale, 1, 9, 24, 2);
  px(g, near, 17, 16, 3, 4);
}));
/** The cable car's rope hangs a little. */
const rope = (x: number): number => 40 + x * 0.12 + Math.sin((x / 512) * Math.PI) * 16;

/** Snow in the wind, and a cable car that has seen better days. */
export function scene(g: G, { time, calm }: View): void {
  const near = T.sky[5]!, white = T.sky[6]!;
  for (let x = 0; x < 512; x++) px(g, near, x, rope(x));
  const ride = calm ? 0.36 : 0.5 - 0.5 * Math.cos(time * 0.11 + 1.2), x = Math.round(ride * 360);
  g.drawImage(cabin(), x, Math.round(rope(x + 13)));
  const gust = calm ? 0 : ease(0.4, 1, Math.sin(time * 0.45));
  for (let i = 0; i < 70; i++) {
    const near = noise(i, 1), t = calm ? 0 : time, y = wrap(noise(i, 2) * 300 + t * (14 + near * 26), 296) - 4;
    const x = wrap(noise(i, 3) * 540 - t * (5 + near * 14) - Math.sin(t * 0.45) * 22 * near + Math.sin(t + i) * 4, 530) - 9;
    const size = near > 0.75 ? 2 : 1;
    px(g, white, x, y, size + gust * near * 4, size);
  }
  if (gust > 0) for (let i = 0; i < 6; i++) dots(g, white, 0.5 * gust, 512 - wrap(time * (150 + i * 23) + i * 97, 640), 60 + i * 31, 60, 1);
  const t = calm ? null : trouble(time, 9, 0.4, 4);
  if (t !== null) for (let i = 0; i < 4; i++) slip(g, 170, 90 + Math.floor(noise(t, i) * 90), 170, 4, (noise(t, i + 4) - 0.5) * 34);
}
