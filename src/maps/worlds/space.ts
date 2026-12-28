import type { View } from '../../core/types';
import { noise } from '../../design/glitch';
import { T } from '../../design/theme';
import { clamp, ease, once, paint, px, slip, soft, sprite, trouble, wrap, type G } from './paint';

/** T.sky: black, navy, indigo, then the planet from light to dark, white, dusty rose. */
type Sky = [string, string, string, string, string, string, string, string];
const PLANET = { x: 318, y: 154, r: 66 };

export function backdrop(g: G): void {
  const [black, navy, indigo, light, tan, brown, white, rose] = T.sky as readonly string[] as Sky;
  // a river of dust from the lower left to the upper right
  paint(g, [black, navy, indigo, rose], (x, y) => {
    const off = Math.abs((y - 190 + x * 0.36) + (soft(x / 50, 3) - 0.5) * 70), cloudy = soft(x / 34, y / 26) * 0.6 + soft(x / 11, y / 9) * 0.4;
    return 0.15 + 2.7 * ease(120, 0, off) * clamp(cloudy * 1.5 - 0.35);
  });
  paint(g, [null, indigo, white], (x, y) => { const s = noise(x + 7, y + 31); return s < 0.0035 ? (s < 0.0012 ? 2 : 1) : null; });
  moon(g, 92, 62, 17, [white, tan, brown, black]);
  // the ring goes behind the planet, then in front of it
  const ring = (front: boolean) => paint(g, [black, brown, tan, light], (x, y) => {
    const dx = x - PLANET.x, dy = (y - PLANET.y) + dx * 0.24, d = Math.hypot(dx, dy * 4.6) / PLANET.r;
    if (d < 1.32 || d > 2.05 || (dy > 0) !== front || Math.abs(d - 1.72) < 0.035) return null;
    return 1 + 1.1 * soft(d * 22, 2) - (!front && Math.hypot(dx, y - PLANET.y) < PLANET.r + 8 ? 1.2 : 0);
  });
  ring(false);
  paint(g, [black, brown, tan, light], (x, y) => {
    const dx = x - PLANET.x, dy = y - PLANET.y, d = Math.hypot(dx, dy) / PLANET.r;
    if (d > 1) return null;
    const band = soft((dy + dx * 0.24 + Math.sin(dx / 13) * 1.6) / 7, 9), sun = (-dx * 0.75 - dy * 0.6) / PLANET.r;
    return clamp(1.45 + sun * 1.5 + (band - 0.5) * 1.3 - ease(0.8, 1, d) * 0.5, 0.05, 3);
  });
  ring(true);
}

function moon(g: G, x: number, y: number, r: number, colors: readonly string[]): void {
  paint(g, colors, (px, py) => {
    const dx = (px - x) / r, dy = (py - y) / r;
    if (dx * dx + dy * dy > 1) return null;
    const hole = [[-0.3, -0.2, 0.24], [0.25, 0.3, 0.2], [-0.35, 0.45, 0.15]].some(([a, b, s]) => Math.hypot(dx - a!, dy - b!) < s!);
    return 1.1 + (dx * 0.8 + dy * 0.5) * 1.7 + (hole ? 0.6 : 0);
  }, { x: x - r, y: y - r, w: r * 2 + 1, h: r * 2 + 1 });
}

/** Rubble that never came down: a broken column and two stones. */
const rubble = once(() => [[10, 26, 1], [14, 9, 2], [8, 7, 3]].map(([w, h, seed]) => sprite(w!, h!, g => {
  const [, navy, indigo, , , brown] = T.sky as readonly string[] as Sky;
  paint(g, [brown, indigo, navy], (x, y) => {
    if (seed === 1) return y < 3 || y > 22 || (x > 1 && x < 8) ? (y > 17 + noise(x, 1) * 5 ? null : 0.4 + x * 0.14) : null;
    return Math.hypot((x - w! / 2) / (w! / 2), (y - h! / 2) / (h! / 2)) > 0.85 + noise(x, y) * 0.2 ? null : 0.3 + (x + y) * 0.09;
  }, { x: 0, y: 0, w: w!, h: h! });
})));

/** Stars twinkle, stones drift, and the planet is only a picture after all. */
export function scene(g: G, { time, calm }: View): void {
  const [, , indigo, light, , , white] = T.sky as readonly string[] as Sky, t = calm ? 0 : time;
  for (let i = 0; i < 16; i++) {
    const x = noise(i, 1) * 508, y = noise(i, 2) * 210, beat = noise(i, Math.floor(t * 1.5 + i * 0.3));
    if (Math.hypot(x - PLANET.x, y - PLANET.y) < PLANET.r + 4) continue;
    px(g, beat > 0.5 ? white : indigo, x, y);
    if (beat > 0.8) { px(g, indigo, x - 1, y, 3, 1); px(g, indigo, x, y - 1, 1, 3); px(g, white, x, y); }
  }
  [[150, 96, 0], [196, 70, 1], [404, 76, 2], [130, 214, 1], [236, 226, 2], [388, 236, 0]].forEach(([x, y, kind], i) =>
    g.drawImage(rubble()[kind!]!, Math.round(x! + Math.sin(t * 0.13 + i) * 9), Math.round(y! + Math.sin(t * 0.4 + i * 2) * 4)));
  if (calm) return;
  const fall = wrap(t, 6.5); // a shooting star
  if (fall < 0.5) for (let i = 0; i < 22; i++) px(g, i < 8 ? white : light, 120 + noise(Math.floor(t / 6.5), 4) * 240 + fall * 260 - i * 2, 20 + fall * 110 - i * 0.85, 2, 1);
  const bad = trouble(t, 7.5, 0.5, 3);
  if (bad !== null) for (let i = 0; i < 6; i++) {
    slip(g, PLANET.x - 140, PLANET.y - 62 + Math.floor(noise(bad, i) * 118), 280, 2 + Math.floor(noise(bad, i + 6) * 7), (noise(bad, i + 12) - 0.5) * 46);
  }
}
