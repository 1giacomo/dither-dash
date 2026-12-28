import type { Piece, PieceDef } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { clipTo, DIRECTION, direction, drawCase, drawChevron, drawEdge } from './parts';

/** px/s, negative = left */
const belt = (p: Piece): number => direction(p) * param(p, 'speed', 60);

export const conveyor: PieceDef = {
  type: 'gadget.conveyor', name: 'Conveyor belt', role: 'gadget', danger: 0.1,
  size: { cols: 4, rows: 1 }, minSize: { cols: 2, rows: 1 }, maxSize: { cols: 8, rows: 1 },
  params: [
    DIRECTION,
    // walking is 96 px/s and running 152: a fast belt can only be beaten by running
    { key: 'speed', label: 'Speed', min: 30, max: 130, step: 5, default: 60, unit: 'px/s' },
  ],
  reach: ownTiles,
  create: () => ({}),
  colliders: rt => [box(pieceRect(rt.piece), 'solid', { belt: belt(rt.piece) })],

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), speed = belt(rt.piece), to = speed > 0 ? 1 : 3;
    // everything moves exactly as fast as the belt carries, so its speed can be read
    const moved = view.time * speed;
    const slide = (every: number, by: number) => ((by % every) + every) % every;
    drawCase(g, r);

    g.save();
    clipTo(g, { x: r.x + 12, y: r.y + 3, w: r.w - 24, h: r.h - 5 });
    for (let x = slide(12, moved) - 12; x < r.w; x += 12) drawChevron(g, r.x + x, r.y + 8, 3, to, COLOR.gold);
    g.restore();

    // a turning wheel at each end
    for (const cx of [r.x + 7, r.x + r.w - 8]) {
      const cy = r.y + 8, angle = moved / 5;
      for (let y = -4; y <= 4; y++) {
        const w = Math.round(Math.sqrt(20 - y * y));
        g.fillStyle = COLOR.dim;
        g.fillRect(cx - w, cy + y, w * 2 + 1, 1);
        g.fillStyle = COLOR.night;
        if (w > 2 && Math.abs(y) < 4) g.fillRect(cx - w + 1, cy + y, w * 2 - 1, 1);
      }
      g.fillStyle = COLOR.ink;
      for (let i = -3; i <= 3; i++) g.fillRect(Math.round(cx + Math.cos(angle) * i), Math.round(cy + Math.sin(angle) * i), 1, 1);
    }

    // the belt: gold on top with cleats running along, coming back underneath
    drawEdge(g, r);
    g.fillStyle = COLOR.dim;
    g.fillRect(r.x, r.y + r.h - 2, r.w, 1);
    for (let x = slide(8, moved); x < r.w; x += 8) {
      g.fillStyle = COLOR.night;
      g.fillRect(r.x + Math.floor(x), r.y + 1, 1, 2);
      g.fillStyle = COLOR.ink;
      g.fillRect(r.x + Math.floor(x), r.y, 1, 1);
    }
    for (let x = slide(8, -moved); x < r.w; x += 8) g.fillRect(r.x + Math.floor(x), r.y + r.h - 2, 1, 2);
  },
};
