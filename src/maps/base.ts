import { COLS, ROWS, TILE } from '../core/constants';
import type { Collider, MapDef } from '../core/types';

export const baseAt = (map: MapDef, col: number, row: number): string => map.base[row]?.[col] ?? '.';

const colliderCache = new Map<string, readonly Collider[]>();

/** The base as a few big boxes instead of hundreds of tiles. */
export function mapColliders(map: MapDef): readonly Collider[] {
  let list = colliderCache.get(map.id);
  if (!list) colliderCache.set(map.id, list = mergeTiles(map));
  return list;
}

function mergeTiles(map: MapDef): Collider[] {
  const used = new Set<number>(), out: Collider[] = [];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    const tile = baseAt(map, col, row);
    if (tile === '.' || used.has(row * COLS + col)) continue;
    let w = 1, h = 1;
    const free = (c: number, r: number) => baseAt(map, c, r) === tile && !used.has(r * COLS + c);
    while (col + w < COLS && free(col + w, row)) w++;
    if (tile !== '=') while (row + h < ROWS && Array.from({ length: w }, (_, i) => free(col + i, row + h)).every(Boolean)) h++;
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) used.add((row + r) * COLS + col + c);
    const box = { x: col * TILE, y: row * TILE, w: w * TILE, h: h * TILE, part: out.length, vx: 0, vy: 0 };
    out.push(tile === '#' ? { ...box, kind: 'solid' }
      : tile === '=' ? { ...box, h: 6, kind: 'oneway' }
      : { ...box, y: box.y + 6, h: box.h - 6, kind: 'hazard' });
  }
  return out;
}
