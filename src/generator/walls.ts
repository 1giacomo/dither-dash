import { COLS, PLAYER_W, ROWS, TILE } from '../core/constants';
import type { Rng } from '../core/rng';
import type { MapDef, Piece, PieceDef } from '../core/types';
import { baseAt } from '../maps';
import { TUNING } from '../motion/tuning';
import { variant } from './board';
import type { Span } from './probe';

/** px one can count on winning per jump off a single wall. 0 while the movement knows no wall jumps. */
export const WALL_CLIMB: number = (TUNING as { wallClimb?: number }).wallClimb ?? 0;
export const canClimb = WALL_CLIMB > 0;
/** Gentle levels never ask for a wall jump. */
export const climbs = (difficulty: number): boolean => canClimb && difficulty >= 0.3;
/** Tiles a climb may go up from where the player stands. */
export const highest = (difficulty: number): number => Math.round(4 + 4 * difficulty);

/** A wall below one end of a place to stand: climb it and you are there. */
export interface Face {
  /** Where the left edge of a player touching the wall is. */
  x: number;
  /** px, from the edge at the top to where the wall ends. */
  top: number; bottom: number;
}

/** The walls of the base that lead up to this place. Edges of the screen cannot be climbed. */
export function facesOf(map: MapDef, s: Span): Face[] {
  const out: Face[] = [], row = Math.round(s.y / TILE);
  for (const side of [-1, 1]) {
    // the outermost tile of the ground here, and the column in front of it
    const col = side < 0 ? Math.floor((s.x0 + PLAYER_W) / TILE) : Math.floor((s.x1 - 1) / TILE), out1 = col + side;
    if (out1 < 0 || out1 >= COLS) continue;
    let r = row;
    while (r < ROWS && baseAt(map, col, r) === '#' && baseAt(map, out1, r) === '.') r++;
    if (r > row) out.push({ x: side < 0 ? col * TILE - PLAYER_W : (col + 1) * TILE, top: s.y, bottom: r * TILE });
  }
  return out;
}

/** Could a player on `a` jump at one of these walls and get up to `b`? Only on paper. */
export function climbable(faces: readonly Face[], a: Span, difficulty: number): boolean {
  return faces.some(f => {
    const rise = a.y - f.top, off = Math.max(0, f.x - a.x1, a.x0 - f.x);
    return rise > 2 * TILE && rise <= highest(difficulty) * TILE && a.y <= f.bottom + 2 * TILE && off <= 3 * TILE;
  });
}

/**
 * Something to climb next to where the player stands: one tall block, or two
 * with a shaft between them. The first piece is the one to end up on.
 */
export function tower(a: Span, tall: readonly PieceDef[], rng: Rng, difficulty: number): Piece[] {
  const rise = rng.int(4, highest(difficulty)), foot = Math.round(a.y / TILE), side = rng.chance(0.5) ? 1 : -1;
  const block = (rows: number, bottom: number): Piece => {
    const piece = variant(rng.pick(tall), rng, difficulty);
    const def = tall.find(d => d.type === piece.type)!, most = (def.maxSize ?? def.size).rows, least = (def.minSize ?? def.size).rows;
    piece.rows = Math.max(least, Math.min(most, rows));
    piece.row = bottom - piece.rows;
    return piece;
  };
  // room to walk in below, or standing on the ground
  const lifted = rng.int(0, 2), goal = block(rise - lifted, foot);
  goal.row = foot - rise;
  const edge = side > 0 ? a.x1 + 3 : a.x0 + PLAYER_W - 3, near = Math.round(edge / TILE) + side * rng.int(-2, 2);
  if (rng.chance(0.45)) {
    goal.col = side > 0 ? near : near - goal.cols;
    return [goal];
  }
  // the wall opposite: 2 or 3 tiles away, and high enough above the ground to get in under it
  const other = block(rng.int(3, 5), 0), gap = rng.int(2, 3);
  other.row = Math.min(foot - 2 - other.rows, goal.row + rng.int(-1, 2));
  if (side > 0) { other.col = near; goal.col = near + other.cols + gap; }
  else { other.col = near - other.cols; goal.col = near - other.cols - gap - goal.cols; }
  return [goal, other];
}
