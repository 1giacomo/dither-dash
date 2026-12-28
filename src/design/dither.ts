import type { Rect } from '../core/types';
import { rgb } from './palette';

/** Ordered-dither threshold (8×8 Bayer matrix), 0 < n < 1. */
export function bayer(x: number, y: number): number {
  let v = 0;
  for (let bit = 0; bit < 3; bit++) {
    const a = (x >> bit) & 1, b = (y >> bit) & 1;
    v = v * 4 + ((a ^ b) * 2 + b);
  }
  return (v + 0.5) / 64;
}

const patterns = new Map<string, CanvasPattern>();

/** A fill style that covers `amount` (0…1) of the pixels with `color` and leaves the rest clear. */
export function ditherPattern(g: CanvasRenderingContext2D, color: string, amount: number): CanvasPattern {
  const level = Math.max(0, Math.min(64, Math.round(amount * 64)));
  const key = `${color}/${level}`;
  let pattern = patterns.get(key);
  if (!pattern) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 8;
    const t = tile.getContext('2d')!;
    t.fillStyle = color;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (bayer(x, y) * 64 < level) t.fillRect(x, y, 1, 1);
    patterns.set(key, pattern = g.createPattern(tile, 'repeat')!);
  }
  return pattern;
}

/** Sprinkle `color` over a box. 0 = nothing, 1 = solid. */
export function ditherRect(g: CanvasRenderingContext2D, r: Rect, color: string, amount: number): void {
  if (amount <= 0) return;
  g.fillStyle = amount >= 1 ? color : ditherPattern(g, color, amount);
  g.fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h));
}

/** Fill a box with a dithered top-to-bottom gradient through `colors`. */
export function ditherRamp(g: CanvasRenderingContext2D, r: Rect, colors: readonly string[]): void {
  const x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
  for (let row = 0; row < h; row++) {
    const at = (h === 1 ? 0 : row / (h - 1)) * (colors.length - 1);
    const i = Math.min(Math.floor(at), Math.max(0, colors.length - 2));
    g.fillStyle = colors[i]!;
    g.fillRect(x, y + row, w, 1);
    const next = colors[i + 1];
    if (next) ditherRect(g, { x, y: y + row, w, h: 1 }, next, at - i);
  }
}

/**
 * Paint a whole picture from a function: `level(x, y)` says how far along
 * `colors` a pixel is (0 = first, 1.5 = halfway between second and third).
 * Slow, so do it once into an offscreen canvas (map backdrops do).
 */
export function ditherField(
  g: CanvasRenderingContext2D, w: number, h: number,
  colors: readonly string[], level: (x: number, y: number) => number,
): void {
  const image = g.createImageData(w, h), palette = colors.map(rgb);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = Math.max(0, Math.min(colors.length - 1, level(x, y)));
    const [r, gr, b] = palette[Math.min(colors.length - 1, Math.floor(v + bayer(x & 7, y & 7)))]!;
    image.data.set([r, gr, b, 255], (y * w + x) * 4);
  }
  g.putImageData(image, 0, 0);
}
