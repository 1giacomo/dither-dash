import type { Collider, Piece, Rect } from '../core/types';
import { pieceRect } from '../core/geometry';
import { ditherRamp, ditherRect } from '../design/dither';
import { T } from '../design/theme';

/** A collider with nothing special about it. */
export const box = (r: Rect, kind: Collider['kind'], extra: Partial<Collider> = {}): Collider =>
  ({ x: r.x, y: r.y, w: r.w, h: r.h, kind, part: 0, vx: 0, vy: 0, ...extra });

/** For pieces that never leave their tiles. */
export const ownTiles = (p: Piece): Rect => pieceRect(p);

/** A piece's number, or its default. */
export const param = (p: Piece, key: string, fallback: number): number => p.params[key] ?? fallback;

/**
 * The house style for anything you can stand on: a bright edge on top, a body
 * that dithers down into shadow, all in the colors of the map. `wear` 0…1 eats the block away.
 */
export function drawSlab(g: CanvasRenderingContext2D, r: Rect, wear = 0): void {
  ditherRamp(g, r, [T.light, T.light, T.mid, T.dark]);
  g.fillStyle = T.edge;
  g.fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), 2);
  g.fillStyle = T.outline;
  g.fillRect(Math.round(r.x), Math.round(r.y + r.h) - 1, Math.round(r.w), 1);
  if (wear > 0) ditherRect(g, r, T.outline, wear * 0.8);
}
