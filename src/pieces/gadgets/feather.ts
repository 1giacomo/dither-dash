import type { PieceDef } from '../../core/types';
import { TILE } from '../../core/constants';
import { overlaps, pieceRect, playerRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { TUNING } from '../../motion/tuning';
import { ownTiles, param } from '../kit';
import { brightSky, loop } from './parts';

/** Thick air: jumping up is as always, coming down is slow. */
export const feather: PieceDef = {
  type: 'gadget.feather', name: 'Slow-fall field', role: 'gadget', danger: 0,
  size: { cols: 3, rows: 4 }, minSize: { cols: 2, rows: 2 }, maxSize: { cols: 8, rows: 8 },
  params: [{ key: 'fall', label: 'Falling speed', min: 1.5, max: 8, step: 0.5, default: 3, unit: 'tiles/s' }],
  reach: ownTiles,
  // Only its middle: platforms inside a field are fine, two fields in one place are not
  occupies: p => {
    const r = pieceRect(p);
    return [{ x: r.x + r.w / 2 - TILE / 2, y: r.y + r.h / 2 - TILE / 2, w: TILE, h: TILE }];
  },
  create: () => ({}),
  colliders: () => [],
  force: (rt, player) => {
    const over = player.vy - param(rt.piece, 'fall', 3) * TILE;
    if (over < 0 || player.grounded || !overlaps(playerRect(player), pieceRect(rt.piece))) return null;
    return { x: 0, y: -TUNING.gravity * TUNING.fallGravity - over * 14 };
  },

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), fall = param(rt.piece, 'fall', 3) * TILE, time = view.calm ? view.time * 0.5 : view.time;
    // thick layers of air sink through the field, and feathers with them, exactly as slowly as you will
    const day = brightSky();
    for (let y = 0; y < r.h; y += 2) {
      const layer = 0.5 + 0.5 * Math.cos(((y - time * fall) / 32) * Math.PI * 2);
      ditherRect(g, { x: r.x, y: r.y + y, w: r.w, h: 2 }, day ? T.line : T.deep, 0.1 + layer * layer * 0.4);
    }
    const count = Math.round((rt.piece.cols * rt.piece.rows) / 1.6);
    for (let i = 0; i < count; i++) {
      const id = rt.piece.id * 13 + i, way = loop((time * fall) / r.h + noise(id));
      const x = Math.floor(r.x + 6 + noise(id, 1) * (r.w - 14) + Math.sin(time * 2 + noise(id, 2) * 6) * 3);
      const y = Math.floor(r.y + 3 + way * (r.h - 8)), tilt = Math.cos(time * 2 + noise(id, 2) * 6) > 0 ? 1 : -1;
      const shape = (dy: number) => {
        g.fillRect(x - 1, y + dy, 3, 1);
        g.fillRect(x + tilt * 2, y - 1 + dy, 1, 1);
        g.fillRect(x - tilt * 2, y + 1 + dy, 1, 1);
      };
      // light above, dark below: that shows on any sky
      g.fillStyle = T.outline;
      shape(1);
      if (day) shape(-1);
      g.fillStyle = i % 3 ? COLOR.gold : COLOR.ink;
      shape(0);
    }
    // clamps in the corners hold the field. Not in the color of edges: there is nothing to stand on
    for (const [cx, sx] of [[r.x, 1], [r.x + r.w, -1]] as const) for (const [cy, sy] of [[r.y, 1], [r.y + r.h, -1]] as const) {
      const at = (x: number, y: number, w: number, h: number) =>
        g.fillRect(sx > 0 ? cx + x : cx - x - w, sy > 0 ? cy + y : cy - y - h, w, h);
      g.fillStyle = T.outline;
      at(-1, -1, 9, 4); at(-1, -1, 4, 9);
      g.fillStyle = COLOR.dim;
      at(0, 0, 7, 2); at(0, 0, 2, 7);
      g.fillStyle = COLOR.ink;
      at(0, 0, 2, 2);
    }
  },
};
