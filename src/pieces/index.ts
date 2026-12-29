import type { Piece, PieceDef, Rect, Rot } from '../core/types';
import { GADGETS } from './gadgets';
import { HAZARDS } from './hazards';
import { PLATFORMS } from './platforms';
import { POWERUPS } from './powers';

/** Every component in the game. Add new ones in the folder they belong to, not here. */
export const PIECES: readonly PieceDef<any>[] = [...PLATFORMS, ...HAZARDS, ...GADGETS, ...POWERUPS];

const byType = new Map(PIECES.map(d => [d.type, d]));

export function pieceDef(type: string): PieceDef<any> {
  const def = byType.get(type);
  if (!def) throw new Error(`There is no piece of type "${type}"`);
  return def;
}
/** Where a piece's solid and deadly parts can get to. Two pieces must not share any of it. */
export const occupied = (piece: Piece): Rect[] => {
  const def = pieceDef(piece.type);
  return def.occupies?.(piece) ?? [def.reach(piece)];
};
export const hasPiece = (type: string): boolean => byType.has(type);

/** A piece with its default size and settings. */
export function makePiece(type: string, id: number, col: number, row: number, rot: Rot = 0): Piece {
  const def = pieceDef(type);
  return {
    id, type, col, row, rot, cols: def.size.cols, rows: def.size.rows,
    params: Object.fromEntries((def.params ?? []).map(p => [p.key, p.default])),
    origin: 'generated',
  };
}
