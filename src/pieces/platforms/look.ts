import type { Rect, Vec, View } from '../../core/types';
import { ditherRamp, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { PLANK } from './common';

type G = CanvasRenderingContext2D;

/** A filled box on whole pixels. */
export function px(g: G, color: string, x: number, y: number, w = 1, h = 1): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), w, h);
}

/**
 * Draw as if (x, y) were the corner of the picture. The dither pattern then
 * travels with the thing instead of crawling over it.
 */
export function at(g: G, x: number, y: number, draw: () => void): void {
  g.save();
  g.translate(Math.round(x), Math.round(y));
  draw();
  g.restore();
}

/** On-off for warnings. People who ask for less motion see the "on" look all the time. */
export const blinkOn = (view: View, perSecond = 8): boolean =>
  view.calm || Math.floor(view.time * perSecond * 2) % 2 === 0;

/** −1, 0 or 1 px. */
export const shake = (view: View, seed: number): number =>
  view.calm ? 0 : Math.round((noise(Math.floor(view.time * 30), seed) - 0.5) * 2.6);

/** A thin platform at the corner of the picture: gold edge, dithered body, square ends. */
export function plank(g: G, w: number, edge: string = COLOR.gold): void {
  ditherRamp(g, { x: 0, y: 1, w, h: PLANK - 1 }, [COLOR.orange, COLOR.orange, COLOR.red, COLOR.crimson]);
  px(g, edge, 0, 0, w, 2);
  px(g, COLOR.crimson, 0, 2, 1, PLANK - 2);
  px(g, COLOR.crimson, w - 1, 2, 1, PLANK - 2);
}

/** A thick block at the corner of the picture: gold edge, lit from the left. */
export function block(g: G, w: number, h: number): void {
  ditherRamp(g, { x: 0, y: 0, w, h }, [COLOR.orange, COLOR.orange, COLOR.red, COLOR.crimson]);
  ditherRect(g, { x: 0, y: 2, w: 1, h: h - 2 }, COLOR.gold, 0.5);
  px(g, COLOR.crimson, w - 1, 2, 1, h - 2);
  px(g, COLOR.crimson, 0, h - 1, w, 1);
  px(g, COLOR.gold, 0, 0, w, 2);
}

const ARROW = {
  up: ['..#..', '.###.', '#####'], down: ['#####', '.###.', '..#..'],
  right: ['##.', '###', '##.'], left: ['.##', '###', '.##'],
} as const;
export type Direction = keyof typeof ARROW;

/** A tiny arrow around (x, y): tells what a plank does before it does it. */
export function arrow(g: G, way: Direction, x: number, y: number, color: string): void {
  const rows = ARROW[way], left = Math.round(x - rows[0].length / 2), top = Math.round(y - 1.5);
  rows.forEach((row, dy) => [...row].forEach((c, dx) => { if (c === '#') px(g, color, left + dx, top + dy); }));
}

/** Calls `draw` every `gap` px on the way from a to b. */
function along(a: Vec, b: Vec, gap: number, draw: (x: number, y: number, i: number) => void): void {
  const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / gap));
  for (let i = 0; i <= steps; i++) draw(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps, i);
}
/** Where something travels. */
export const track = (g: G, a: Vec, b: Vec, color: string = COLOR.dim, gap = 4): void =>
  along(a, b, gap, (x, y) => px(g, color, x, y));
export const wire = (g: G, a: Vec, b: Vec, color: string): void => track(g, a, b, color, 1);
/** What something hangs from. */
export const chain = (g: G, a: Vec, b: Vec): void => along(a, b, 2, (x, y, i) =>
  i % 2 ? px(g, COLOR.crimson, x, y) : px(g, COLOR.dim, x - 1, y - 1, 2, 2));

/** The machine part things turn around or hang from. */
export function hub(g: G, x: number, y: number, light: string = COLOR.gold): void {
  at(g, x, y, () => {
    px(g, COLOR.dim, -3, -4, 6, 8);
    px(g, COLOR.dim, -4, -3, 8, 6);
    px(g, COLOR.panel, -3, -3, 6, 6);
    px(g, light, -1, -1, 2, 2);
  });
}

/** Four corners: something will be here, but it isn't now. */
export function corners(g: G, r: Rect, color: string): void {
  const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
  for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]] as const) {
    px(g, color, cx, cy);
    px(g, color, cx + sx, cy);
    px(g, color, cx + 2 * sx, cy);
    px(g, color, cx, cy + sy);
  }
}

/** A box falling to pixels, `t` seconds after it broke. The same every time. */
export function debris(g: G, r: Rect, t: number, seed: number, view: View): void {
  if (view.calm) return ditherRect(g, r, COLOR.orange, 0.8 - t * 2);
  const count = Math.min(90, Math.round((r.w * r.h) / 7));
  for (let i = 0; i < count; i++) {
    const life = 0.35 + 0.35 * noise(seed, i);
    if (t > life) continue;
    const x = r.x + noise(seed + 1, i) * r.w + (noise(seed + 2, i) - 0.5) * 50 * t;
    const y = r.y + noise(seed + 3, i) * r.h - noise(seed + 4, i) * 45 * t + 260 * t * t;
    const color = [COLOR.gold, COLOR.orange, COLOR.orange, COLOR.red, COLOR.crimson][Math.floor(noise(seed + 5, i) * 5)]!;
    const size = t < life * 0.6 ? 2 : 1;
    px(g, color, x, y, size, size);
  }
}

/** Pixels gathering where something is about to come back. 0 = a faint trace, 1 = nearly there. */
export function trace(g: G, r: Rect, amount: number): void {
  corners(g, r, COLOR.dim);
  if (amount > 0) ditherRect(g, r, COLOR.orange, amount * 0.75);
}
