import { STEP, TILE } from '../../core/constants';
import { pieceRect, standIn } from '../../core/geometry';
import type { Piece, PieceDef, Rect } from '../../core/types';
import { param } from '../kit';
import { give } from './act';
import { drawCapsule } from './icons';
import { POWERS, SAVE, STAR, type PowerKind } from './kinds';

/** A little bigger than it looks: catching it should feel generous. */
const catchArea = (p: Piece): Rect => {
  const r = pieceRect(p);
  return { x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 };
};

/** Lies there until somebody touches it. It comes back when the level starts again. */
const pickup = (kind: PowerKind): PieceDef<{ there: boolean }> => ({
  type: `power.${kind.key}`, name: kind.name, role: 'power', danger: 0,
  size: { cols: 1, rows: 1 },
  ...(kind.amount ? { params: [kind.amount] } : {}),
  reach: catchArea,
  occupies: p => [pieceRect(p)],
  create: () => ({ there: true }),
  colliders: () => [],
  pickUp: (rt, player) => {
    if (!rt.state.there) return false;
    rt.state.there = false;
    const amount = kind.amount ? param(rt.piece, kind.amount.key, kind.amount.default) : 1;
    give(player, kind.id, amount);
    if (kind.id === STAR) player.safe = Math.max(player.safe, amount + STEP);
    if (kind.id === SAVE) {
      const at = standIn(rt.piece);
      player.savedX = at.x; player.savedY = at.y;
    }
    return true;
  },
  draw: (g, rt, view) => {
    if (!rt.state.there) return;
    const { col, row, id } = rt.piece;
    const bob = view.calm ? 0 : Math.round(Math.sin(view.time * 3 + id) * 1.4);
    drawCapsule(g, kind.id, col * TILE, row * TILE + bob, view.calm ? 0.6 : 0.6 + 0.4 * Math.sin(view.time * 4 + id));
  },
});

/** Everything that can be picked up. What each one does is in act.ts, how it looks on the player in aura.ts. */
export const POWERUPS: PieceDef<any>[] = POWERS.map(pickup);
