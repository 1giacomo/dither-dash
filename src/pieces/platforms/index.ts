import type { PieceDef } from '../../core/types';
import { box, drawSlab, ownTiles } from '../kit';
import { pieceRect } from '../../core/geometry';

const block: PieceDef = {
  type: 'block.single', name: 'Block', role: 'support', danger: 0,
  size: { cols: 1, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 4 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid')],
  draw: (g, rt) => drawSlab(g, pieceRect(rt.piece)),
};

/** Thin, and you can jump up through it. */
const platform: PieceDef = {
  type: 'platform.plain', name: 'Platform', role: 'support', danger: 0,
  size: { cols: 3, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 6, rows: 1 },
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box({ ...pieceRect(rt.piece), h: 6 }, 'oneway')],
  draw: (g, rt) => drawSlab(g, { ...pieceRect(rt.piece), h: 6 }),
};

export const PLATFORMS: PieceDef<any>[] = [platform, block];
