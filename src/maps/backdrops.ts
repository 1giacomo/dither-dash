import { HEIGHT, WIDTH } from '../core/constants';
import { ditherField } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';

/**
 * One picture per map, painted once behind everything.
 *
 * Each is a function from a pixel to a brightness: 0 is night, 1 is plum, 2 is
 * crimson. Big areas stay under 0.4, so the ground, the hazards and above all
 * the player stand out. Crimson is for lonely pixels: a crimson line would look
 * like something that kills.
 */
type Backdrop = (g: CanvasRenderingContext2D) => void;

const paint = (level: (x: number, y: number) => number): Backdrop => g =>
  ditherField(g, WIDTH, HEIGHT, [COLOR.night, COLOR.plum, COLOR.crimson], level);

const clamp = (v: number, min = 0, max = 1): number => Math.max(min, Math.min(max, v));
/** 0 below `from`, 1 above `to`, soft in between. Works backwards too. */
const ease = (from: number, to: number, v: number): number => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** Noise without hard edges: one random value per whole number, blended. */
function soft(x: number, y = 0): number {
  const cx = Math.floor(x), cy = Math.floor(y), fx = ease(0, 1, x - cx), fy = ease(0, 1, y - cy);
  const top = noise(cx, cy) * (1 - fx) + noise(cx + 1, cy) * fx;
  const low = noise(cx, cy + 1) * (1 - fx) + noise(cx + 1, cy + 1) * fx;
  return top * (1 - fy) + low * fy;
}
/** Lonely pixels. `share` is how many of them light up. */
const stars = (x: number, y: number, share: number): number =>
  noise(x + 3, y + 11) < share ? 0.5 + noise(y, x) : 0;

/** A low sun, cut into slices by the haze over the horizon. */
export const sunrise = paint((x, y) => {
  const sx = 316, sy = 186, horizon = 224, far = Math.hypot(x - sx, y - sy);
  if (y > horizon) { // its reflection, broken up by the water
    const wide = 58 * (1 - (y - horizon) / 90) * (0.5 + noise(y >> 1, 4));
    return Math.abs(x - sx) < wide && y % 4 < 2 ? 0.55 : 0.1;
  }
  const slice = y > sy - 18 && (y - sy + 18) % 11 < (y - sy + 30) / 11;
  if (far < 62 && !slice) return 0.42 + 0.4 * ease(-62, 40, y - sy);
  return 0.34 * ease(270, 60, far) + stars(x, y, 0.0012 * ease(190, 40, y));
});

/** Two suns that never meet, over a flat sea. */
export const twinSuns = paint((x, y) => {
  const horizon = 214, big = Math.hypot(x - 338, y - 104), small = Math.hypot(x - 186, y - 58);
  if (y >= horizon) {
    const deep = y - horizon, wave = noise(x >> 3, y >> 1);
    const near = Math.min(Math.abs(x - 338) / 46, Math.abs(x - 186) / 22);
    if (y === horizon) return 0.6;
    return y % 3 === 0 && wave > 0.45 + near * 0.3 + deep / 260 ? 0.6 : 0.08;
  }
  if (big < 46) return 0.42 + 0.35 * ease(-46, 46, y - 104);
  if (small < 21) return 0.46 + 0.32 * ease(-21, 21, y - 58);
  // light in steps around whichever sun is closer
  const halo = Math.min((big - 46) / 22, (small - 21) / 13);
  return 0.07 + 0.1 * ease(60, horizon, y) + 0.055 * Math.max(0, 4 - Math.floor(halo)) + stars(x, y, 0.001);
});

/** A city against the last light, with a few people still up. */
export const skyline = paint((x, y) => {
  const glow = 0.4 * ease(30, 250, y);
  // the near row of houses first, because it hides the far one
  for (const [far, width, low, high] of [[0, 38, 240, 96], [1, 26, 196, 104]] as const) {
    const house = Math.floor((x + far * 17) / width), left = house * width - far * 17;
    const top = low - Math.floor(noise(house, 21 + far) * high);
    const mast = noise(house, 31 + far) > 0.7 && x === left + (width >> 1) && y > top - 16;
    if (y < top && !mast) continue;
    if (far) return 0.15;
    const wx = x - left - 5, wy = y - top - 7;
    const window = wx >= 0 && wx < width - 9 && wx % 7 < 2 && wy >= 0 && wy % 9 < 3;
    const lit = window && noise(house * 9 + Math.floor(wx / 7), Math.floor(wy / 9)) > 0.8;
    return lit ? (noise(house, Math.floor(wy / 9) + 40) > 0.85 ? 1.3 : 1) : 0;
  }
  return glow + stars(x, y, 0.0015 * ease(120, 10, y));
});

/** The sun is there, but something sits in front of it. */
export const eclipse = paint((x, y) => {
  const dx = x - 256, dy = y - 108, far = Math.hypot(dx, dy);
  if (far < 58) return 0;
  if (far < 60) return dx + dy > 40 ? 1.25 : 0.8;
  const angle = Math.atan2(dy, dx), ray = soft((angle + Math.PI) * 5.4, 7);
  return 0.3 * ease(112, 58, far) + (0.1 + 0.24 * ray) * ease(300, 80, far) + stars(x, y, 0.0014 * ease(90, 220, far));
});

/** Daylight falls in from far above. Dust hangs in it. */
export const lightShaft = paint((x, y) => {
  const down = y / HEIGHT, sway = x - 256 - y * 0.22;
  const beams = [[-96, 24], [-14, 40], [84, 18]] as const;
  const lit = beams.some(([middle, half]) => Math.abs(sway - middle * (1 + down * 0.5)) < half * (0.8 + down * 0.5));
  const strata = Math.sin(y / 9 + soft(x / 60, 2) * 5) > 0.86 ? 0.07 : 0;
  const dust = lit ? stars(x, y, 0.004) : 0;
  return 0.05 + strata + (lit ? 0.4 : 0.12) * ease(1.05, 0, down) + dust;
});

/** Wind-blown ridges, each lit along its crest. */
export const dunes = paint((x, y) => {
  let level = 0.05 + 0.13 * ease(0, 130, y) + stars(x, y, 0.0015 * ease(130, 20, y));
  for (let i = 0; i < 5; i++) {
    const crest = 104 + i * 38 + Math.sin(x / (62 + i * 13) + i * 2.1) * (13 + i * 2) + Math.sin(x / 23 + i * 5) * 3;
    if (y < crest) break;
    const ripple = Math.sin((y - crest) * 0.9 + x / 17) > 0.8 ? 0.06 : 0;
    level = 0.03 + (0.46 - i * 0.05) * ease(34, 0, y - crest) + ripple;
  }
  return level;
});

/** Layers of rock around a hollow, like an echo that got stuck. */
export const echoes = paint((x, y) => {
  const dx = (x - 268) / 1.7, dy = y - 142;
  const far = Math.hypot(dx, dy) + soft(x / 46, y / 34) * 38;
  const band = (far / 15) % 1;
  return 0.05 + 0.24 * ease(190, 20, far) + (band < 0.16 ? 0.24 * ease(220, 40, far) : 0);
});

/** Heavy clouds, slanted rain and one bolt far away. */
export const storm = paint((x, y) => {
  let bolt = 396;
  for (let i = 0; i < 9; i++) { // walk down the bolt to this height
    const step = clamp(y - 58 - i * 14, 0, 14);
    bolt += step * (noise(i, 77) - 0.5) * 2.6;
  }
  const off = Math.abs(x - bolt);
  if (y > 58 && y < 184 && off < 0.8) return noise(y, 12) > 0.9 ? 1.6 : 1;
  const cloud = soft(x / 54, y / 22) * 0.6 + soft(x / 21 + 9, y / 11) * 0.4, base = 78 + soft(x / 40, 5) * 26;
  const flash = 0.2 * ease(90, 4, off) * ease(230, 60, y);
  if (y < base) return 0.04 + 0.62 * ease(0.42, 0.85, cloud) * ease(-30, 60, y) + flash;
  const lane = Math.floor((x + y * 0.42) / 5), run = (y + noise(lane, 3) * 90) % 90;
  const rain = Math.floor(x + y * 0.42) % 5 === 0 && run < 16 + noise(lane, 8) * 22 && noise(lane, 6) > 0.4;
  return 0.08 + flash + (rain ? 0.4 : 0);
});

/** A tidy grid with a bad connection: whole strips slipped sideways and stayed there. */
export const brokenGrid = paint((x, y) => {
  const strip = Math.floor(y / 6), torn = noise(strip, 50) > 0.68;
  const px = x + (torn ? Math.round((noise(strip, 51) - 0.5) * 44) : 0);
  if (torn && y % 6 === 0 && noise(strip, 52) > 0.55) { // a scar at the edge of a strip
    const from = noise(strip, 53) * WIDTH;
    if (x > from && x < from + 20 + noise(strip, 54) * 60) return noise(x >> 2, strip) > 0.92 ? 1.6 : 0.85;
  }
  const horizon = 132, below = y - horizon;
  if (below < 0) {
    const wire = px % 32 === 0 || (y + 4) % 32 === 0;
    return 0.03 + 0.2 * ease(-110, 0, below) + (wire ? (torn ? 0.45 : 0.24) : 0);
  }
  const depth = 1400 / below;                       // rows get closer towards the horizon
  const across = Math.abs((((px - 256) * depth) / 520) % 1);
  const thick = depth / 520;
  const line = across < thick || across > 1 - thick || Math.floor(depth / 3) !== Math.floor(1400 / (below + 1) / 3);
  // too close to the horizon the lines would melt into a block, so they fade in
  return 0.05 + 0.2 * ease(26, 0, below) + (line ? 0.46 * ease(6, 44, below) : 0);
});

/** Everything here is slowly going down the drain. */
export const whirl = paint((x, y) => {
  const dx = x - 262, dy = (y - 150) * 1.45, far = Math.hypot(dx, dy);
  if (far < 13) return 0;
  const arm = 0.5 + 0.5 * Math.sin(Math.atan2(dy, dx) * 3 + Math.log(far) * 5.2);
  const grain = soft(x / 9, y / 6) * 0.2;
  return 0.04 + (0.5 * arm ** 3 + grain * arm) * ease(300, 24, far) + (far < 16 ? 0.9 : 0) + stars(x, y, 0.0016);
});
