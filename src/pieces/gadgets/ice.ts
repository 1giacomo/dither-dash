import type { PieceDef } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { ditherRamp, ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { drawEdge, loop } from './parts';

/** Slow to get going and slow to stop. */
export const ice: PieceDef = {
  type: 'gadget.ice', name: 'Ice', role: 'gadget', danger: 0.15,
  size: { cols: 4, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 8, rows: 1 },
  params: [{ key: 'grip', label: 'Grip', min: 0.04, max: 0.4, step: 0.02, default: 0.1 }],
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid', { grip: param(rt.piece, 'grip', 0.1) })],

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece);
    ditherRamp(g, r, [COLOR.ink, COLOR.ink, COLOR.dim, COLOR.plum, COLOR.line]);
    // facets: every tile is cracked a little differently
    for (let x = 0; x < r.w; x += 16) {
      const at = r.x + x + 3 + Math.floor(noise(rt.piece.id, x) * 7);
      g.fillStyle = COLOR.plum;
      for (let i = 0; i < 5; i++) g.fillRect(at + i, r.y + 13 - i, 1, 1);
      g.fillStyle = COLOR.dim;
      g.fillRect(at + 5, r.y + 7, 1, 2);
      g.fillRect(at + 2, r.y + 5, 3, 1);
    }
    // a gleam slides across, the way you will
    const at = view.calm ? r.w * 0.3 : loop(view.time / 2.6) * (r.w + 60) - 30;
    for (let y = 2; y < r.h - 1; y++) for (const [off, w] of [[0, 4], [7, 2]] as const) {
      const from = Math.max(0, Math.round(at) + off - y), to = Math.min(r.w, Math.round(at) + off - y + w);
      if (to > from) ditherRect(g, { x: r.x + from, y: r.y + y, w: to - from, h: 1 }, COLOR.ink, 1);
    }
    drawEdge(g, r);
  },
};
