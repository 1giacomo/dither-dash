import { HEIGHT, WIDTH } from '../../core/constants';
import type { MapDef, Rect, View } from '../../core/types';
import { bayer, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { rgb } from '../../design/palette';

/** What all worlds paint with. Backdrops are painted once, scenes every frame. */
export type G = CanvasRenderingContext2D;

export const clamp = (v: number, min = 0, max = 1): number => Math.max(min, Math.min(max, v));
/** 0 below `from`, 1 above `to`, soft in between. Works backwards too. */
export const ease = (from: number, to: number, v: number): number => {
  const t = clamp((v - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** The rest of a division that is never negative: for things that leave on one side and come back on the other. */
export const wrap = (v: number, size: number): number => ((v % size) + size) % size;

/** Noise without hard edges: one random value per whole number, blended. */
export function soft(x: number, y = 0): number {
  const cx = Math.floor(x), cy = Math.floor(y), fx = ease(0, 1, x - cx), fy = ease(0, 1, y - cy);
  const top = noise(cx, cy) * (1 - fx) + noise(cx + 1, cy) * fx;
  const low = noise(cx, cy + 1) * (1 - fx) + noise(cx + 1, cy + 1) * fx;
  return top * (1 - fy) + low * fy;
}

export function canvas(w: number, h: number): G {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c.getContext('2d')!;
}

/** What is being painted right now, in the world's own pixels. It is larger than the level when the window has room around it. */
export let room: Rect = { x: 0, y: 0, w: WIDTH, h: HEIGHT };
/** All the way across: a strip, and everything from a height down. */
export const band = (y: number, h: number): Rect => ({ x: room.x, y, w: room.w, h });
export const down = (y: number): Rect => band(y, Math.max(1, room.y + room.h - y));
/** Numbers for things that stand `step` px apart, all the way across. Number i is the same thing in every window. */
export const along = (step: number): number[] => {
  const from = Math.floor(room.x / step) - 1;
  return Array.from({ length: Math.ceil(room.w / step) + 3 }, (_, i) => from + i);
};
/** For what drifts across: out on one side, `spare` px further, and back in on the other. */
export const pass = (v: number, spare: number): number => room.x - spare + wrap(v, room.w + 2 * spare);

interface World { backdrop(g: G): void; scene(g: G, view: View): void }
/**
 * Hangs a world behind a map, moved so that both fit together. `area` is the
 * part of it that `g` shows, in pixels of the level: more than the level when
 * the scenery goes on around it.
 */
export function placed(world: World, dx = 128, dy = 96): Required<Pick<MapDef, 'backdrop' | 'scene'>> {
  const within = (g: G, area: Rect, draw: () => void): void => {
    const before = room;
    room = { ...area, x: area.x - dx, y: area.y - dy };
    g.save();
    g.translate(-room.x, -room.y);
    try { draw(); } finally { g.restore(); room = before; }
  };
  const level = { x: 0, y: 0, w: WIDTH, h: HEIGHT };
  return {
    backdrop: (g, area = level) => within(g, area, () => world.backdrop(g)),
    scene: (g, view, area = level) => within(g, area, () => world.scene(g, view)),
  };
}

/**
 * Paint a shape on top of what is there. `level(x, y)` says how far along
 * `colors` a pixel is, like ditherField. The color null and the level null both
 * leave the pixel alone, so [null, sun] with 0.2 is a faint glow.
 */
export function paint(g: G, colors: readonly (string | null)[], level: (x: number, y: number) => number | null, box: Rect = room): void {
  const x0 = Math.round(box.x), y0 = Math.round(box.y), w = Math.round(box.w), h = Math.round(box.h);
  const layer = canvas(w, h), image = layer.createImageData(w, h), pixels = new Uint32Array(image.data.buffer);
  const palette = colors.map(c => { if (!c) return 0; const [r, gr, b] = rgb(c); return (255 << 24 | b << 16 | gr << 8 | r) >>> 0; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = level(x + x0, y + y0);
    if (v === null) continue;
    pixels[y * w + x] = palette[Math.floor(clamp(v, 0, colors.length - 1) + bayer((x + x0) & 7, (y + y0) & 7))] ?? 0;
  }
  layer.putImageData(image, 0, 0);
  g.drawImage(layer.canvas, x0, y0);
}

/** A filled box on whole pixels. */
export function px(g: G, color: string, x: number, y: number, w = 1, h = 1): void {
  g.fillStyle = color;
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
/** The same, but only `amount` of its pixels. */
export const dots = (g: G, color: string, amount: number, x: number, y: number, w: number, h: number): void =>
  ditherRect(g, { x, y, w, h }, color, amount);

/** A small picture out of letters. A space or an unknown letter stays empty. */
export function stamp(g: G, rows: readonly string[], x: number, y: number, colors: Record<string, string>, scale = 1): void {
  rows.forEach((row, dy) => [...row].forEach((letter, dx) => {
    const color = colors[letter];
    if (color) px(g, color, Math.round(x) + dx * scale, Math.round(y) + dy * scale, scale, scale);
  }));
}

/** Push a strip of the finished picture sideways: the signal slipped. */
export function slip(g: G, x: number, y: number, w: number, h: number, by: number): void {
  if (by) g.drawImage(g.canvas, x - room.x, y - room.y, w, h, x + Math.round(by), y, w, h);
}
/**
 * Every `every` seconds something goes wrong for `long` seconds: returns a
 * number that changes 15 times a second while it does, else null.
 */
export function trouble(time: number, every: number, long: number, start = 0): number | null {
  const at = wrap(time - start, every);
  return at < long ? Math.floor(time * 15) : null;
}

/** Make something expensive the first time it is needed. */
export function once<R>(make: () => R): () => R {
  let made: { it: R } | undefined;
  return () => (made ??= { it: make() }).it;
}
/** A little picture of its own, to be drawn often. */
export function sprite(w: number, h: number, draw: (g: G) => void): HTMLCanvasElement {
  const g = canvas(w, h);
  draw(g);
  return g.canvas;
}
