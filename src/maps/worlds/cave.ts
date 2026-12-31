import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { clamp, dots, ease, once, paint, px, room, slip, soft, sprite, trouble, wrap, type G } from './paint';

/** T.sky: black, deep green, green, pale green, amber, light amber, dusty pink. */
type Sky = [string, string, string, string, string, string, string];
/** Glowing mushrooms: top of the cap, half its width, and which color it has. */
const CAPS = [
  { x: 172, y: 122, r: 50, tint: 4 }, { x: 348, y: 96, r: 62, tint: 4 }, { x: 262, y: 176, r: 26, tint: 6 },
  { x: 118, y: 186, r: 24, tint: 6 }, { x: 424, y: 196, r: 26, tint: 6 }, { x: 300, y: 222, r: 18, tint: 4 },
  { x: 508, y: 138, r: 42, tint: 6 }, { x: 14, y: 150, r: 38, tint: 4 },
];

export function backdrop(g: G): void {
  const [black, deep, green, pale, , light] = T.sky as readonly string[] as Sky;
  // light fills the cave around each mushroom
  paint(g, [black, deep, green, pale], (x, y) => {
    let glow = 0;
    for (const c of CAPS) glow += (c.r / 62) * ease(c.r * 3.2, 0, Math.hypot(x - c.x, (y - c.y - 14) * 1.1));
    return clamp(0.35 + glow * 1.7 + (soft(x / 26, y / 18) - 0.5) * 0.9, 0, 2.7);
  });
  // rock columns and teeth in front of the light
  paint(g, [null, black, deep], (x, y) => {
    const down = 62 + soft(x / 15, 40) * 44 * ease(0.35, 0.9, soft(x / 60, 41)) + soft(x / 4, 42) * 9;
    const up = 266 - soft(x / 17, 50) * 34 * ease(0.3, 0.9, soft(x / 52, 51)) - soft(x / 4, 52) * 7;
    return y < down || y > up ? 1.25 : null;
  });
  for (const c of CAPS) {
    const cap = c.r * 0.72, tint = T.sky[c.tint]!;
    // stem, then a cap with spots, lit from inside along its lower rim
    paint(g, [green, pale, light], (x, y) => {
      const t = (y - c.y - cap) / (288 - c.y), half = c.r * (0.17 + 0.1 * t) + Math.sin(y / 17 + c.x) * 1.5;
      const dx = x - c.x - Math.sin(t * 3) * c.r * 0.12;
      return Math.abs(dx) > half ? null : 1.05 * ease(0.5, 0, t) + 0.35 - (dx / half) * 0.35;
    }, { x: c.x - c.r, y: c.y + cap - 3, w: c.r * 2, h: 291 - c.y - cap });
    paint(g, [deep, tint, light], (x, y) => {
      const dx = (x - c.x) / c.r, t = (y - c.y) / cap, half = Math.sqrt(clamp(1 - (1 - t) ** 2.2));
      if (t > 1 || Math.abs(dx) > half) return null;
      if (t > 0.86) return (x - c.x) % 4 ? 1.2 : 0.5; // gills
      const spot = [[-0.45, 0.5, 0.14], [0.1, 0.3, 0.17], [0.55, 0.62, 0.12], [-0.08, 0.72, 0.09]].some(([sx, sy, r]) => Math.hypot(dx - sx!, (t - sy!) * 0.72) < r!);
      return spot ? 1.5 : 0.3 + t * 0.6 - Math.abs(dx) * 0.25;
    }, { x: c.x - c.r, y: c.y, w: c.r * 2, h: cap });
  }
}

/** A ring of light, from narrow to wide. */
const halos = once(() => Array.from({ length: 6 }, (_, f) => sprite(200, 160, g => {
  const light = T.sky[4]!;
  paint(g, [null, light], (x, y) => {
    const d = Math.hypot(x - 100, (y - 80) * 1.2), at = 60 + f * 6;
    return 0.16 * (1 - f / 6) * ease(16, 0, Math.abs(d - at));
  }, { x: 0, y: 0, w: 200, h: 160 });
})));

/** Spores rise, drops fall, and the mushrooms breathe light. */
export function scene(g: G, { time, calm }: View): void {
  const [, , , pale, amber, light] = T.sky as readonly string[] as Sky;
  if (!calm) CAPS.slice(0, 2).forEach((c, i) => {
    const beat = wrap(time * 0.4 + i * 0.5, 1) * 9;
    if (beat < 6) g.drawImage(halos()[Math.floor(beat)]!, c.x - 100, c.y - 62);
  });
  for (let i = 0; i < 44; i++) {
    const t = calm ? 0 : time, y = 280 - wrap(noise(i, 1) * 240 + t * (5 + noise(i, 2) * 9), 236);
    const x = room.x + 20 + noise(i, 3) * (room.w - 40) + Math.sin(t * 0.7 + i * 2) * 9;
    if (noise(i, Math.floor(t * 2)) > 0.12) px(g, i % 3 ? amber : light, x, y, i % 5 ? 1 : 2, i % 5 ? 1 : 2);
  }
  if (calm) return;
  for (let i = 0; i < 4; i++) {
    const age = wrap(time * 0.55 + i * 0.27, 1), x = [84, 218, 296, 452][i]!, y = 88 + (age * 1.5) ** 2 * 90;
    if (y < 262) px(g, pale, x, y, 1, 4);
  }
  const t = trouble(time, 8, 0.45, 4), c = CAPS[Math.floor(time / 8) % 2]!;
  if (t !== null) for (let i = 0; i < 4; i++) slip(g, c.x - c.r - 10, c.y + Math.floor(noise(t, i) * c.r * 0.7), c.r * 2 + 20, 4, (noise(t, i + 4) - 0.5) * 32);
  if (t !== null) dots(g, pale, 0.12, c.x - c.r, c.y, c.r * 2, c.r * 0.7);
}
