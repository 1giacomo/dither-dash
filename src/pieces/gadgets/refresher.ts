import type { PieceDef, Piece, Rect } from '../../core/types';
import { STEP } from '../../core/constants';
import { overlaps, pieceRect, playerRect } from '../../core/geometry';
import { ditherRect } from '../../design/dither';
import { COLOR } from '../../design/palette';
import { param } from '../kit';
import { drawChevron, launchFor } from './parts';

/** A little bigger than it looks: catching it should feel generous. */
const catchArea = (p: Piece): Rect => {
  const r = pieceRect(p);
  return { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 };
};

/**
 * Hangs in the air and lends one more jump: press jump while touching it.
 * It works through `force` alone. The player remembers a jump pressed in
 * mid-air for a moment (`buffer`), and that is what this piece answers to.
 */
export const refresher: PieceDef<{ wait: number; kick: boolean }> = {
  type: 'gadget.refresher', name: 'Air jump', role: 'gadget', danger: 0,
  size: { cols: 1, rows: 1 },
  params: [
    { key: 'height', label: 'Jump height', min: 2, max: 5, step: 0.25, default: 3.25, unit: 'tiles' },
    { key: 'recharge', label: 'Recharge time', min: 0.5, max: 6, step: 0.5, default: 2, unit: 's' },
  ],
  reach: catchArea,
  create: () => ({ wait: 0, kick: false }),
  colliders: () => [],
  step: (rt, dt, world) => {
    const s = rt.state, p = world.player;
    s.wait = Math.max(0, s.wait - dt);
    s.kick = s.wait === 0 && !p.dead && !p.grounded && p.coyote <= 0 && p.buffer > 0
      && overlaps(playerRect(p), catchArea(rt.piece));
    if (s.kick) s.wait = param(rt.piece, 'recharge', 2);
  },
  // one tick: whatever is missing to a fresh jump
  force: (rt, player) => rt.state.kick
    ? { x: 0, y: (-launchFor(param(rt.piece, 'height', 3.25)) - player.vy) / STEP }
    : null,

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), full = 1 - rt.state.wait / param(rt.piece, 'recharge', 2), ready = rt.state.wait === 0;
    const bob = view.calm || !ready ? 0 : Math.round(Math.sin(view.time * 3 + rt.piece.id) * 1.4);
    const cx = r.x + 8, cy = r.y + 8 + bob;
    const pulse = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 5);
    if (ready) for (let i = 2; i > 0; i--) {
      const h = 7 + i * 2;
      ditherRect(g, { x: cx - h + 2, y: cy - h, w: h * 2 - 4, h: h * 2 }, COLOR.gold, 0.05 + pulse * 0.06);
      ditherRect(g, { x: cx - h, y: cy - h + 2, w: h * 2, h: h * 2 - 4 }, COLOR.gold, 0.05 + pulse * 0.06);
    }
    // a dark disc in a ring that fills up again from below
    for (let y = -7; y < 7; y++) {
      const w = Math.round(Math.sqrt(49 - (y + 0.5) ** 2)), filled = (7 - y) / 14 <= full;
      const inner = Math.round(Math.sqrt(Math.max(0, 25 - (y + 0.5) ** 2)));
      g.fillStyle = ready ? COLOR.gold : filled ? COLOR.orange : COLOR.line;
      g.fillRect(cx - w, cy + y, w * 2, 1);
      g.fillStyle = COLOR.night;
      if (inner) g.fillRect(cx - inner, cy + y, inner * 2, 1);
    }
    const color = ready ? COLOR.ink : COLOR.line;
    drawChevron(g, cx - 1, cy - 2, 2, 0, color);
    drawChevron(g, cx - 1, cy + 2, 2, 0, color);
  },
};
