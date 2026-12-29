import { HEIGHT, PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import type { Vec } from '../core/types';

/** Ways through a level: how much two of them have in common. */

/** px per cell of the grid that is used to compare, and rows above the screen. */
const CELL = 8, ABOVE = 10, ACROSS = WIDTH / CELL, DOWN = HEIGHT / CELL + ABOVE;
/** Closer than this to where a run begins or ends says nothing: they all do. */
const ENDS = 3 * TILE;
/** Closer than this is the same way. */
export const NEXT_TO = 1.75 * TILE;

export type Area = (x: number, y: number) => boolean;

/** Everywhere within `by` px of a path. `x` and `y` are the player's top-left corner, as in the path. */
export function along(path: readonly Vec[], by: number): Area {
  const cells = new Uint8Array(ACROSS * DOWN), reach = Math.ceil(by / CELL);
  let last = -1;
  for (const { x, y } of path) {
    const col = Math.floor(x / CELL), row = Math.floor(y / CELL) + ABOVE, here = row * 1000 + col;
    if (here === last) continue;
    last = here;
    for (let r = Math.max(0, row - reach); r <= Math.min(DOWN - 1, row + reach); r++) {
      for (let c = Math.max(0, col - reach); c <= Math.min(ACROSS - 1, col + reach); c++) {
        if (Math.hypot(r - row, c - col) * CELL <= by) cells[r * ACROSS + c] = 1;
      }
    }
  }
  return (x, y) => cells[Math.max(0, Math.min(DOWN - 1, Math.floor(y / CELL) + ABOVE)) * ACROSS + Math.max(0, Math.min(ACROSS - 1, Math.floor(x / CELL)))] === 1;
}

/** The part of a path that is nowhere near the other one. */
export function apart(path: readonly Vec[], other: readonly Vec[], by = NEXT_TO): Vec[] {
  const near = along(other, by);
  return path.filter(p => !near(p.x, p.y));
}

/** Without the first and the last few steps, which every way has in common. */
export function middle(path: readonly Vec[]): Vec[] {
  const a = path[0], b = path[path.length - 1];
  if (!a || !b) return [];
  return path.filter(p => Math.hypot(p.x - a.x, p.y - a.y) > ENDS && Math.hypot(p.x - b.x, p.y - b.y) > ENDS);
}

/** 0: the same places. 1: nothing in common but the start and the goal. */
export function unlike(a: readonly Vec[], b: readonly Vec[]): number {
  const share = (p: readonly Vec[], q: readonly Vec[]) => { const m = middle(p); return m.length < 4 ? 0 : apart(m, q).length / m.length; };
  return Math.max(share(a, b), share(b, a));
}

/** Would a player say that these two went the same way? */
export const sameWay = (a: readonly Vec[], b: readonly Vec[]): boolean => unlike(a, b) < 0.3;

/** px travelled. */
export const lengthOf = (path: readonly Vec[]): number =>
  path.reduce((n, p, i) => (i ? n + Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y) : 0), 0);

/** A stretch of a path, from and to as shares of its length. */
export function stretch(path: readonly Vec[], from: number, to: number): Vec[] {
  const all = lengthOf(path);
  let n = 0;
  return path.filter((p, i) => {
    if (i) n += Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y);
    return n >= from * all && n <= to * all;
  });
}

export const boxAt = (p: Vec) => ({ x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H });
