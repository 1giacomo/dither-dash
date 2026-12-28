import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { box, ownTiles } from '../kit';
import { at, block, solid } from './look';

/** A single block: whatever the world is made of, with something carved into it. */
export const single: PieceDef = {
  type: 'block.single', name: 'Block', role: 'support', danger: 0,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 4 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  draw: (g, { piece }) => {
    const r = pieceRect(piece);
    at(g, r.x, r.y, () => block(g, r.w, r.h, 'one', { seed: piece.id }));
  },
};

/** In the way. Climb it, or find a way around. */
export const wall: PieceDef = {
  type: 'block.wall', name: 'Wall', role: 'support', danger: 0.05,
  size: { cols: 1, rows: 3 }, minSize: { cols: 1, rows: 2 }, maxSize: { cols: 2, rows: 6 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  draw: (g, { piece }) => {
    const r = pieceRect(piece);
    at(g, r.x, r.y, () => block(g, r.w, r.h, 'courses', { seed: piece.id }));
  },
};

/** The columns of a staircase. Neighbours of the same height are one column. */
function columns(p: Piece): (Rect & { part: number })[] {
  const r = pieceRect(p), out: (Rect & { part: number })[] = [];
  const risesLeft = p.rot === 1 || p.rot === 2, hangs = p.rot >= 2;
  for (let i = 0; i < p.cols; i++) {
    const nth = risesLeft ? p.cols - 1 - i : i, high = Math.ceil(((nth + 1) * p.rows) / p.cols) * TILE;
    const last = out[out.length - 1];
    if (last && last.h === high) last.w += TILE;
    else out.push({ x: r.x + i * TILE, y: hangs ? r.y : r.y + r.h - high, w: TILE, h: high, part: i });
  }
  return out;
}

/** rot 0 rises to the right, 1 to the left. 2 and 3 are the same two hanging upside down. */
export const steps: PieceDef = {
  type: 'block.steps', name: 'Steps', role: 'support', danger: 0,
  size: { cols: 3, rows: 3 }, minSize: { cols: 2, rows: 2 }, maxSize: { cols: 5, rows: 5 },
  rotations: [0, 1, 2, 3],
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => columns(rt.piece).map((c): Collider => box(c, 'solid', { part: c.part })),
  draw: (g, { piece }) => {
    const r = pieceRect(piece), list = columns(piece), at0 = (x: number) => list.find(c => x < c.x - r.x + c.w)!;
    at(g, r.x, r.y, () => solid(g, `steps ${piece.rot}`, r.h, {
      w: r.w, top: x => at0(x).y - r.y, bottom: x => at0(x).y - r.y + at0(x).h, holds: () => true,
    }, 'courses', { seed: piece.id }));
  },
};
