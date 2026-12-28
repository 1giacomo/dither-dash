import type { Collider, Piece, PieceDef, Rect } from '../../core/types';
import { TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { box, ownTiles } from '../kit';
import { at, block, px } from './look';

/** A cut stone: one carved square per tile. */
export const single: PieceDef = {
  type: 'block.single', name: 'Block', role: 'support', danger: 0,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 4 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  draw: (g, rt) => {
    const r = pieceRect(rt.piece);
    at(g, r.x, r.y, () => {
      block(g, r.w, r.h);
      for (let y = 0; y < r.h; y += TILE) for (let x = 0; x < r.w; x += TILE) {
        px(g, COLOR.crimson, x + 4, y + 5, 8, 1);
        px(g, COLOR.crimson, x + 4, y + 6, 1, 6);
        px(g, COLOR.gold, x + 5, y + 12, 7, 1);
        px(g, COLOR.gold, x + 11, y + 6, 1, 6);
      }
    });
  },
};

/** Mortar lines: a course every 8 px, every second one shifted by half a brick. */
function bricks(g: CanvasRenderingContext2D, w: number, h: number): void {
  for (let y = 8, course = 1; y < h; y += 8, course++) px(g, COLOR.night, 1, y, w - 2);
  for (let y = 2, course = 0; y < h; y = (course + 1) * 8 + 1, course++) {
    for (let x = course % 2 ? 4 : 12; x < w - 1; x += TILE) px(g, COLOR.night, x, y, 1, Math.min((course + 1) * 8, h - 1) - y);
  }
}

/** In the way. Climb it, or find a way around. */
export const wall: PieceDef = {
  type: 'block.wall', name: 'Wall', role: 'support', danger: 0.05,
  size: { cols: 1, rows: 3 }, minSize: { cols: 1, rows: 2 }, maxSize: { cols: 2, rows: 6 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  draw: (g, rt) => {
    const r = pieceRect(rt.piece);
    at(g, r.x, r.y, () => { block(g, r.w, r.h); bricks(g, r.w, r.h); });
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
  draw: (g, rt) => {
    const hangs = rt.piece.rot >= 2, r = pieceRect(rt.piece);
    // one picture for all columns, so the shading runs through
    at(g, r.x, r.y, () => {
      g.beginPath();
      for (const c of columns(rt.piece)) g.rect(c.x - r.x, c.y - r.y, c.w, c.h);
      g.clip();
      block(g, r.w, r.h);
      bricks(g, r.w, r.h);
      const list = columns(rt.piece);
      list.forEach((c, i) => {
        const x = c.x - r.x, y = c.y - r.y;
        if (!hangs) px(g, COLOR.gold, x, y, c.w, 2);
        else px(g, COLOR.crimson, x, y + c.h - 1, c.w, 1);
        // light on the left faces, shade on the right ones, but only where they are open
        for (const [next, color, edge] of [[list[i - 1], COLOR.gold, x], [list[i + 1], COLOR.crimson, x + c.w - 1]] as const) {
          const open = c.h - (next?.h ?? 0);
          if (next && open > 0) ditherRect(g, { x: edge, y: hangs ? c.h - open : y + 2, w: 1, h: open - (hangs ? 0 : 2) }, color, color === COLOR.gold ? 0.5 : 1);
        }
      });
    });
  },
};
