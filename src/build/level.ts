import { TILE } from '../core/constants';
import { overlaps, pieceRect, playerRect } from '../core/geometry';
import type { Level, Piece, Vec, World } from '../core/types';
import { isFree } from '../editor/edit';
import { contains } from '../editor/hit';
import { pieceDef } from '../pieces';

/** What building needs of the running game. */
export interface Site {
  readonly level: Level;
  readonly world: World;
  /** Another version of the level, while the run goes on. */
  swap(level: Level): void;
}

/** The same level with other pieces. The engine's proof and its teams were about how it was before. */
export function rebuilt(level: Level, pieces: Piece[]): Level {
  const { proof: _, teams: __, ...rest } = level;
  return { ...rest, pieces };
}
export const freeId = (level: Level): number => level.pieces.reduce((max, p) => Math.max(max, p.id), 0) + 1;

/** Is the player right where it would be? A power-up may be there: it is simply picked up. */
export const inTheWay = ({ player }: World, piece: Piece): boolean =>
  pieceDef(piece.type).role !== 'power' && overlaps(pieceRect(piece), playerRect(player));

/** Would it stand in nobody's way? Not in the player's either, nor in front of the start and the goal. */
export function fits({ level, world }: Site, piece: Piece): boolean {
  if (!isFree(level, piece)) return false;
  if (inTheWay(world, piece)) return false;
  const r = pieceRect(piece);
  return ![level.goal, level.start].some(t => overlaps(r, { x: t.col * TILE, y: (t.row - 1) * TILE + 2, w: TILE, h: TILE * 2 - 2 }));
}

/** How far beside a moving part one may still point at it, in px. */
const NEAR = 2;

/** The piece at this spot: its tiles, or a part of it that has moved away from them. */
export function pieceAt({ level, world }: Site, at: Vec): Piece | null {
  // what is drawn on top comes last
  const own = level.pieces.filter(p => contains(pieceRect(p), at)).pop();
  if (own) return own;
  const rt = world.pieces.find(rt => rt.def.colliders(rt).some(c => contains({ x: c.x - NEAR, y: c.y - NEAR, w: c.w + NEAR * 2, h: c.h + NEAR * 2 }, at)));
  return rt ? level.pieces.find(p => p.id === rt.piece.id) ?? null : null;
}
