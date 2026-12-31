import { playerRect } from '../../core/geometry';
import type { Collider, PlayerState, Rect } from '../../core/types';
import { EPS } from '../../motion/near';

/**
 * What things are while the freeze stops them. What kills turns into a block of ice:
 * one can stand on it, bump into it and jump off its sides, as with any other block.
 */

/** px by which that block is bigger than what kills, because that is a little smaller than what one sees. */
const MORE = 2;

/** The block something deadly turns into. Null when there is nothing to see there. */
export const iceOf = (c: Collider): Rect | null =>
  (c.ice !== undefined ? c.ice : { x: c.x - MORE, y: c.y - MORE, w: c.w + 2 * MORE, h: c.h + 2 * MORE });

/** The same colliders in the cold, in their full size: for finding out where one could stand then. */
export const inTheCold = (list: readonly Collider[]): Collider[] => list.flatMap(c => {
  const ice = c.kind === 'hazard' ? iceOf(c) : c;
  return ice ? [{ ...c, x: ice.x, y: ice.y, w: ice.w, h: ice.h, vx: 0, vy: 0, belt: 0, kind: c.kind === 'hazard' ? 'solid' : c.kind, round: false }] : [];
});

/** A collider of piece `id` while everything stands still for this player, who never ends up inside the ice. */
export function standStill(c: Collider, id: number, p: Readonly<PlayerState>): Collider | null {
  if (c.kind !== 'hazard') return { ...c, vx: 0, vy: 0, belt: 0 };
  const ice = iceOf(c), left = ice && makeRoom(ice, playerRect(p), p.grounded && p.groundPiece === id && p.groundPart === c.part);
  return left && { ...left, kind: 'solid', part: c.part, vx: 0, vy: 0 };
}

/**
 * The ice leaves out whoever is in the way when it forms, on the side where that takes the least,
 * and grows back as they leave. So it never pushes or squashes anybody, nobody is stuck in it,
 * and nobody gets deeper into it than they were. Whoever stands on it keeps the ground under their
 * feet (`stands`) up to the edge. Looks only at where the player is now.
 */
function makeRoom(ice: Rect, body: Rect, stands: boolean): Rect | null {
  const left = body.x + body.w - ice.x, right = ice.x + ice.w - body.x, top = body.y + body.h - ice.y, bottom = ice.y + ice.h - body.y;
  const least = Math.min(left, right, top, bottom);
  if (least <= EPS) return ice;
  const { x, y, w, h } = ice;
  const rest = stands || least === top ? { x, y: body.y + body.h, w, h: h - top }
    : least === left ? { x: body.x + body.w, y, w: w - left, h }
    : least === right ? { x, y, w: w - right, h }
    : { x, y, w, h: h - bottom };
  return rest.w > EPS && rest.h > EPS ? rest : null;
}
