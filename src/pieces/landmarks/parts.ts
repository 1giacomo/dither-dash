import type { Collider, Rect, Vec } from '../../core/types';
import { T, type Theme } from '../../design/theme';
import { around, moved } from '../platforms/common';
import { px } from '../platforms/look';

/** What the landmarks have in common. */
export type G = CanvasRenderingContext2D;

/** Something thin to ride on: one can jump up through it, and it takes you along. */
export const ride = (now: Rect, before: Rect, part = 0): Collider => moved(now, before, 'oneway', part);

export const middle = (r: Rect): Vec => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/**
 * The room something takes that travels from u = 0 to u = 1, in pieces: other
 * things may stand right beside its path. Its way must not turn within one step.
 */
export function slices(steps: number, at: (u: number) => Rect): Rect[] {
  const n = Math.max(1, Math.ceil(steps));
  return Array.from({ length: n }, (_, i) => around(at(i / n), at((i + 1) / n)));
}

/** A small picture out of letters. A letter without a color stays empty. */
export function stamp(g: G, rows: readonly string[], x: number, y: number, colors: Record<string, string>, scale = 1): void {
  rows.forEach((row, dy) => {
    for (let from = 0; from < row.length;) {
      const letter = row[from]!, start = from;
      while (++from < row.length && row[from] === letter);
      const color = colors[letter];
      if (color) px(g, color, Math.round(x) + start * scale, Math.round(y) + dy * scale, (from - start) * scale, scale);
    }
  });
}

/** A filled circle. */
export function disc(g: G, color: string, x: number, y: number, r: number): void {
  for (let dy = -r; dy < r; dy++) {
    const half = Math.round(Math.sqrt(r * r - (dy + 0.5) ** 2));
    if (half) px(g, color, Math.round(x) - half, Math.round(y) + dy, half * 2, 1);
  }
}

/** A tight rope with a dark line beside it. Drawn in runs, along whichever way is longer. */
export function rope(g: G, a: Vec, b: Vec): void {
  const steep = Math.abs(b.y - a.y) > Math.abs(b.x - a.x), [u, v] = steep ? ['y', 'x'] as const : ['x', 'y'] as const;
  const [from, to] = a[u] < b[u] ? [a, b] : [b, a], u0 = Math.round(from[u]), u1 = Math.round(to[u]);
  const off = (at: number) => Math.round(from[v] + ((to[v] - from[v]) * (at - u0)) / Math.max(1, u1 - u0));
  for (let at = u0; at <= u1;) {
    const start = at, side = off(at);
    while (++at <= u1 && off(at) === side);
    for (const [color, by] of [[T.outline, 1], [T.line, 0]] as const) {
      if (steep) px(g, color, side + by, start, 1, at - start); else px(g, color, start, side + by, at - start, 1);
    }
  }
}

/** A mast of crossed bars, down from (x, y). It stands behind everything. */
export function mast(g: G, x: number, y: number, bottom: number): void {
  const left = Math.round(x) - 4, top = Math.round(y);
  if (bottom <= top) return;
  px(g, T.outline, left - 1, top, 3, bottom - top);
  px(g, T.outline, left + 6, top, 3, bottom - top);
  for (let i = 0; i < bottom - top; i++) {
    const at = i % 12;
    px(g, T.line, left + 1 + (at < 6 ? at : 11 - at), top + i);
  }
  px(g, T.line, left, top, 1, bottom - top);
  px(g, T.line, left + 7, top, 1, bottom - top);
}

const pictures = new WeakMap<Theme, Map<string, HTMLCanvasElement>>();
/** Something drawn pixel by pixel, painted once per theme. */
export function picture(key: string, w: number, h: number, draw: (g: G) => void): HTMLCanvasElement {
  let known = pictures.get(T);
  if (!known) pictures.set(T, known = new Map());
  let done = known.get(key);
  if (!done) {
    done = document.createElement('canvas');
    done.width = w; done.height = h;
    draw(done.getContext('2d')!);
    known.set(key, done);
  }
  return done;
}
