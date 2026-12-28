import { STEP, TILE } from '../../core/constants';
import { overlaps, playerRect } from '../../core/geometry';
import type { Collider, ParamSpec, Piece, Rect, World } from '../../core/types';
import { param } from '../kit';

/**
 * Two rules hold for everything in this folder:
 *  - thin planks (6 px) are one-way, anything thicker is solid
 *  - a piece's tiles are where it rests, with its top on the grid. `reach` is where it can go
 */
export const PLANK = 6;

/** Things that fall, turn or vanish announce it at least this long. */
export const WARNING = 0.6;

/** The plank along the top of the piece's first row. */
export const plankRect = (p: Piece): Rect =>
  ({ x: p.col * TILE, y: p.row * TILE, w: p.cols * TILE, h: PLANK });

/** Distances and speeds are set in tiles, which is what a level is measured in. */
export const tiles = (p: Piece, key: string, fallback: number): number => param(p, key, fallback) * TILE;

export const shifted = (r: Rect, x: number, y: number): Rect => ({ x: r.x + x, y: r.y + y, w: r.w, h: r.h });

/** The smallest box around both. */
export function around(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

/** A collider that knows where it was a tick ago, so riders are carried at its true speed. */
export const moved = (now: Rect, before: Rect, kind: Collider['kind'], part = 0): Collider =>
  ({ x: now.x, y: now.y, w: now.w, h: now.h, kind, part, vx: (now.x - before.x) / STEP, vy: (now.y - before.y) / STEP });

/** How far into a repeating rhythm we are. Also right for times before zero. */
export const into = (t: number, length: number): number => ((t % length) + length) % length;

/** 0…1 with a soft start and a soft end. */
export const ease = (u: number): number => {
  const v = Math.max(0, Math.min(1, u));
  return v * v * (3 - 2 * v);
};

/** Nothing solid may appear inside the player. */
export const isFree = (r: Rect, world: World): boolean =>
  world.player.dead || !overlaps(playerRect(world.player), r);

/** Shifts a rhythm, so that several of the same piece can take turns. */
export const PHASE: ParamSpec = { key: 'phase', label: 'Head start (part of its rhythm)', min: 0, max: 0.95, step: 0.05, default: 0 };

/** Which way something turns. */
export const TURN: ParamSpec = { key: 'turn', label: 'Turns (1 = clockwise, -1 = the other way)', min: -1, max: 1, step: 2, default: 1 };
export const turnOf = (p: Piece): 1 | -1 => param(p, 'turn', 1) < 0 ? -1 : 1;
