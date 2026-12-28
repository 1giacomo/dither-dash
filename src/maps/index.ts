import { COLS, HEIGHT, ROWS, TILE, WIDTH } from '../core/constants';
import type { Collider, MapDef } from '../core/types';
import { ditherField, ditherRamp } from '../design/dither';
import { COLOR } from '../design/palette';

const meadow: MapDef = {
  id: 'first-light', name: 'First light',
  base: [
    ...Array<string>(13).fill('.'.repeat(COLS)),
    '######....................######',
    '######....................######',
    '######....................######',
    '######....................######',
    '######~~~~~~~~~~~~~~~~~~~~######',
  ],
  starts: [{ col: 1, row: 12 }, { col: 3, row: 12 }],
  goals: [{ col: 30, row: 12 }, { col: 28, row: 12 }],
  backdrop: g => ditherField(g, WIDTH, HEIGHT, [COLOR.night, COLOR.plum], (x, y) =>
    0.55 - Math.hypot(x - WIDTH * 0.62, y - HEIGHT * 0.95) / 420),
};

export const MAPS: readonly MapDef[] = [meadow];

export function mapById(id: string): MapDef {
  const map = MAPS.find(m => m.id === id);
  if (!map) throw new Error(`There is no map called "${id}"`);
  return map;
}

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

/** Ground, one-way platforms and void. Painted once per level into its own canvas. */
export function drawBase(g: CanvasRenderingContext2D, map: MapDef): void {
  for (const c of mapColliders(map)) {
    if (c.kind === 'hazard') { ditherRamp(g, c, [COLOR.plum, COLOR.night]); continue; }
    ditherRamp(g, c, [COLOR.orange, COLOR.red, COLOR.crimson, COLOR.plum, COLOR.night]);
    g.fillStyle = COLOR.gold;
    g.fillRect(c.x, c.y, c.w, 2);
  }
}
