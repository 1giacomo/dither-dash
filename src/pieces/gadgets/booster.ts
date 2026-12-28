import type { PieceDef } from '../../core/types';
import { STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { COLOR } from '../../design/palette';
import { box, ownTiles, param } from '../kit';
import { DIRECTION, direction, drawCase, drawChevron, drawEdge, launchFor, loop, rim } from './parts';

const REST = 1;

/** Touch its top and you fly: a small hop, and a fixed speed to the side whatever you did before. */
export const booster: PieceDef<{ t: number }> = {
  type: 'gadget.booster', name: 'Booster', role: 'gadget', danger: 0.15,
  size: { cols: 2, rows: 1 }, minSize: { cols: 1, rows: 1 }, maxSize: { cols: 4, rows: 1 },
  params: [
    DIRECTION,
    { key: 'speed', label: 'Throw speed', min: 200, max: 400, step: 10, default: 300, unit: 'px/s' },
    { key: 'hop', label: 'Hop height', min: 0.5, max: 4, step: 0.25, default: 1.25, unit: 'tiles' },
  ],
  reach: ownTiles,
  create: () => ({ t: REST }),
  step: (rt, dt) => { rt.state.t = Math.min(REST, rt.state.t + dt); },
  // the hop gets the player off the ground, where friction would eat the speed
  colliders: rt => [box(pieceRect(rt.piece), 'solid', { bounce: launchFor(param(rt.piece, 'hop', 1.25)) })],
  onContact: (rt, contact) => { if (contact.side === 'bottom') rt.state.t = 0; },
  // for the two ticks after the touch: exactly what is missing to the throw speed
  force: (rt, player) => rt.state.t < 2.5 * STEP
    ? { x: (direction(rt.piece) * param(rt.piece, 'speed', 300) - player.vx) / STEP, y: 0 }
    : null,

  draw: (g, rt, view) => {
    const r = pieceRect(rt.piece), dir = direction(rt.piece), fired = rt.state.t < 0.25;
    drawCase(g, r);
    // arrows light up one after another, like on a runway
    const count = Math.max(2, Math.floor((r.w - 4) / 8)), lit = loop(view.time * (view.calm ? 0.6 : 1.6)) * (count + 1);
    for (let i = 0; i < count; i++) {
      const behind = lit - i, x = r.x + r.w / 2 + dir * (i - (count - 1) / 2) * 8;
      const color = fired || (behind >= 0 && behind < 1) ? COLOR.ink : behind >= 1 && behind < 2 ? COLOR.gold : COLOR.orange;
      drawChevron(g, x - 1, r.y + 8, 4, dir > 0 ? 1 : 3, color);
    }
    drawEdge(g, r);
    // the kicker plate at the back snaps up when it fires
    if (fired && !view.calm) {
      const x = dir > 0 ? r.x : r.x + r.w - 3;
      g.fillStyle = rim();
      g.fillRect(x, r.y - 5, 3, 6);
      g.fillStyle = COLOR.ink;
      g.fillRect(x + (dir > 0 ? 0 : 1), r.y - 4, 2, 5);
    }
  },
};
