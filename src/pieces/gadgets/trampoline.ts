import type { PieceDef } from '../../core/types';
import { pieceRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { box, ownTiles, param } from '../kit';
import { drawChevron, launchFor, loop, rim } from './parts';

const REST = 2; // seconds after which nothing moves any more

/** How far the mat hangs down, in px: deep right after a landing, then it swings out. */
const sag = (t: number, calm: boolean): number =>
  t >= REST ? 0 : calm ? 5 * Math.max(0, 1 - t * 4) : 8 * Math.exp(-5 * t) * Math.cos(t * 30);

export const trampoline: PieceDef<{ t: number }> = {
  type: 'gadget.trampoline', name: 'Trampoline', role: 'gadget', danger: 0,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  params: [{ key: 'power', label: 'Bounce height', min: 4, max: 12, step: 0.5, default: 7, unit: 'tiles' }],
  reach: ownTiles,
  create: () => ({ t: REST }),
  step: (rt, dt) => { rt.state.t = Math.min(REST, rt.state.t + dt); },
  colliders: rt => [box(pieceRect(rt.piece), 'solid', { bounce: launchFor(param(rt.piece, 'power', 7)) })],
  onContact: (rt, contact) => { if (contact.side === 'bottom') rt.state.t = 0; },

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), half = r.w / 2, deep = sag(rt.state.t, view.calm), floor = r.y + r.h;
    const mat = (x: number) => r.y + Math.round(Math.max(-2, deep) * (1 - ((x + 0.5 - half) / half) ** 2));
    // body, only below the mat
    for (let x = 0; x < r.w; x++) {
      const y = mat(x);
      g.fillStyle = x === 0 || x === r.w - 1 ? rim() : COLOR.panel;
      g.fillRect(r.x + x, y, 1, floor - y);
    }
    // a coil at every tile's edge, its rings squeezed together as the mat comes down
    const gap = (r.w - 7) / rt.piece.cols;
    for (let i = 0; i <= rt.piece.cols; i++) {
      const x = Math.round(i * gap), top = mat(x + 3) + 4, tall = floor - 4 - top;
      for (let ring = 0; ring < 4; ring++) {
        g.fillStyle = ring % 2 ? COLOR.dim : COLOR.ink;
        g.fillRect(r.x + x + 1 + (ring % 2), top + Math.round((ring / 3) * tall), 4, 1);
      }
    }
    // arrows rising between them: more for a stronger bounce
    const arrows = 1 + Math.round((param(rt.piece, 'power', 7) - 4) / 4);
    for (let i = 0; i < arrows; i++) {
      const way = loop(view.time * (view.calm ? 0.4 : 0.9) + i / arrows), y = floor - 5 - way * 8;
      if (y <= mat(half) + 4) continue;
      for (let k = 0; k < rt.piece.cols; k++) drawChevron(g, r.x + 3 + (k + 0.5) * gap, y, 2, 0, COLOR.gold);
    }
    g.fillStyle = rim();
    g.fillRect(r.x, floor - 3, r.w, 3);
    ditherRect(g, { x: r.x, y: floor - 3, w: r.w, h: 1 }, COLOR.gold, 0.5);
    for (let x = 0; x < r.w; x++) {
      g.fillStyle = T.edge;
      g.fillRect(r.x + x, mat(x), 1, 2);
      g.fillStyle = COLOR.gold;
      g.fillRect(r.x + x, mat(x) + 2, 1, 1);
    }
  },
};
