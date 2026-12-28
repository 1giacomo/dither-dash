import type { PieceDef } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { drawCase, drawEdge, loop } from './parts';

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
    drawCase(g, r);
    // a gleam slides across the dark glass, the way you will
    const at = view.calm ? r.w * 0.3 : loop(view.time / 2.6) * (r.w + 60) - 30;
    for (let y = 2; y < r.h - 1; y++) for (const [off, w] of [[0, 4], [7, 2]] as const) {
      const from = Math.max(1, Math.round(at) + off - y), to = Math.min(r.w - 1, Math.round(at) + off - y + w);
      if (to > from) ditherRect(g, { x: r.x + from, y: r.y + y, w: to - from, h: 1 }, COLOR.dim, 0.7);
    }
    // frost on top, and icicles: where honey drips round and gold, ice hangs sharp and white
    for (let x = 1; x < r.w - 1; x += 5) {
      const long = 4 + Math.floor(noise(rt.piece.id * 17 + x) * 7), wide = Math.min(5, r.w - 1 - x);
      for (let y = 0; y < long; y++) {
        const w = Math.max(1, Math.round(wide * (1 - y / long))), left = r.x + x + ((wide - w) >> 1);
        g.fillStyle = COLOR.ink;
        g.fillRect(left, r.y + 4 + y, w, 1);
        if (w > 1) { g.fillStyle = COLOR.dim; g.fillRect(left + w - 1, r.y + 4 + y, 1, 1); }
      }
    }
    g.fillStyle = COLOR.ink;
    g.fillRect(r.x + 1, r.y + 2, r.w - 2, 3);
    drawEdge(g, r);
  },
};
