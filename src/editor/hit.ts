import { TILE } from '../core/constants';
import { goalRect, pieceRect } from '../core/geometry';
import type { Level, Piece, Rect, Tile, Vec, World } from '../core/types';
import { pieceDef } from '../pieces';
import { limits, pieceById, type Selection, type Side } from './edit';

/** Finding out what is under the mouse. All in level pixels. */

export const contains = (r: Rect, p: Vec): boolean => p.x >= r.x && p.y >= r.y && p.x < r.x + r.w && p.y < r.y + r.h;

export const startRect = (t: Tile): Rect => ({ x: t.col * TILE, y: t.row * TILE, w: TILE, h: TILE });

/** The selected piece first, then whatever is drawn on top. */
export function hit(level: Level, at: Vec, selected: Selection = null, world?: World): Selection {
  const current = pieceById(level, selected);
  if (current && contains(pieceRect(current), at)) return current.id;
  if (selected === 'start' && contains(startRect(level.start), at)) return 'start';
  if (selected === 'goal' && contains(goalRect(level.goal), at)) return 'goal';
  for (let i = level.pieces.length - 1; i >= 0; i--) if (contains(pieceRect(level.pieces[i]!), at)) return level.pieces[i]!.id;
  if (contains(goalRect(level.goal), at)) return 'goal';
  if (contains(startRect(level.start), at)) return 'start';
  // moving parts can be far away from the piece's own tiles
  return world?.pieces.find(rt => rt.def.colliders(rt).some(c => contains(c, at)))?.piece.id ?? null;
}

export interface Handle extends Vec { side: Side }

/** Centres of the resize handles. Empty for pieces with one fixed size. */
export function handles(p: Piece): Handle[] {
  const { min, max } = limits(pieceDef(p.type), p.rot), r = pieceRect(p), out: Handle[] = [];
  const wide = max.cols > min.cols, tall = max.rows > min.rows;
  for (const y of [-1, 0, 1] as const) for (const x of [-1, 0, 1] as const) {
    if ((!x && !y) || (x && !wide) || (y && !tall)) continue;
    out.push({ x: r.x + ((x + 1) / 2) * r.w, y: r.y + ((y + 1) / 2) * r.h, side: { x, y } });
  }
  return out;
}

export function handleAt(p: Piece, at: Vec, room = 4): Handle | null {
  const near = handles(p).filter(h => Math.abs(h.x - at.x) <= room && Math.abs(h.y - at.y) <= room);
  const far = (h: Handle) => Math.hypot(h.x - at.x, h.y - at.y);
  return near.sort((a, b) => far(a) - far(b))[0] ?? null;
}
