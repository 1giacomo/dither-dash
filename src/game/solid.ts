import { PLAYER_H, PLAYER_W } from '../core/constants';
import { overlaps } from '../core/geometry';
import type { Level, Rect, Vec } from '../core/types';
import { mapById, mapColliders } from '../maps';
import { occupied } from '../pieces';

/** Everything that takes up room in a level, also where it only comes by. */
export const solids = (level: Level): Rect[] => [...mapColliders(mapById(level.mapId)), ...level.pieces.flatMap(occupied)];

/**
 * Whoever stands at `at` (the top left corner of them) climbs on top of what
 * stands in the same place now. Without anything there, or without room above
 * it, they stay where they are.
 */
export function onTop(level: Level, at: Vec): Vec {
  const all = solids(level);
  for (let y = at.y; y > 0;) {
    const inside = all.filter(s => overlaps(s, { x: at.x, y, w: PLAYER_W, h: PLAYER_H }));
    if (!inside.length) return { x: at.x, y };
    y = Math.min(...inside.map(s => s.y)) - PLAYER_H;
  }
  return at;
}
