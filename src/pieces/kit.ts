import type { Collider, Piece, Rect } from '../core/types';
import { pieceRect } from '../core/geometry';
import { ditherRamp, ditherRect } from '../design/dither';
import { COLOR } from '../design/palette';

/** A collider with nothing special about it. */
export const box = (r: Rect, kind: Collider['kind'], extra: Partial<Collider> = {}): Collider =>
  ({ x: r.x, y: r.y, w: r.w, h: r.h, kind, part: 0, vx: 0, vy: 0, ...extra });

/** For pieces that never leave their tiles. */
export const ownTiles = (p: Piece): Rect => pieceRect(p);

/** A piece's number, or its default. */
export const param = (p: Piece, key: string, fallback: number): number => p.params[key] ?? fallback;

/**
 * The house style for anything you can stand on: a bright gold edge on top,
 * orange dithering down into crimson. `wear` 0…1 eats the block away.
 */
export function drawSlab(g: CanvasRenderingContext2D, r: Rect, wear = 0): void {
  ditherRamp(g, r, [COLOR.orange, COLOR.orange, COLOR.red, COLOR.crimson]);
  g.fillStyle = COLOR.gold;
  g.fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), 2);
  g.fillStyle = COLOR.night;
  g.fillRect(Math.round(r.x), Math.round(r.y + r.h) - 1, Math.round(r.w), 1);
  if (wear > 0) ditherRect(g, r, COLOR.night, wear * 0.8);
}
