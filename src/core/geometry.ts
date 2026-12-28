import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from './constants';
import type { Collider, Piece, PlayerState, Rect, Tile, Vec } from './types';

export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Does the box touch the ellipse that fits inside `e`? */
export function overlapsRound(box: Rect, e: Rect): boolean {
  const rx = e.w / 2, ry = e.h / 2, cx = e.x + rx, cy = e.y + ry;
  const dx = (Math.max(box.x, Math.min(cx, box.x + box.w)) - cx) / rx;
  const dy = (Math.max(box.y, Math.min(cy, box.y + box.h)) - cy) / ry;
  return dx * dx + dy * dy < 1;
}

export const touches = (box: Rect, c: Collider): boolean =>
  overlaps(box, c) && (!c.round || overlapsRound(box, c));

/** A piece's box in pixels, without moving parts. */
export const pieceRect = (p: Piece): Rect =>
  ({ x: p.col * TILE, y: p.row * TILE, w: p.cols * TILE, h: p.rows * TILE });

export const playerRect = (p: Readonly<PlayerState>): Rect =>
  ({ x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H });

/** Top-left of a player standing in this tile. */
export const standIn = (t: Tile): Vec =>
  ({ x: t.col * TILE + (TILE - PLAYER_W) / 2, y: (t.row + 1) * TILE - PLAYER_H });

/** The goal's touch area: its tile and the one above. */
export const goalRect = (t: Tile): Rect =>
  ({ x: t.col * TILE + 2, y: (t.row - 1) * TILE, w: TILE - 4, h: TILE * 2 });

export const inGrid = (col: number, row: number): boolean =>
  col >= 0 && row >= 0 && col < COLS && row < ROWS;
