/** Shared by the three inside-*.test.ts files, so that they can run side by side. */
import { describe, expect, it } from 'vitest';
import { inGrid } from '../src/core/geometry';
import { generate } from '../src/generator';
import { MAPS } from '../src/maps';

const PARTS = 3;

/** Every third map, starting with `part`. */
export function checkInside(part: 0 | 1 | 2): void {
  describe('generated levels', () => {
    for (const map of MAPS.filter((_, i) => i % PARTS === part)) it(`stay inside ${map.name}`, { timeout: 30_000 }, () => {
      for (let seed = 0; seed < 25; seed++) for (const p of generate({ map, seed, difficulty: 0.5 }).pieces) {
        expect(inGrid(p.col, p.row) && inGrid(p.col + p.cols - 1, p.row + p.rows - 1), `${p.type} at ${p.col},${p.row}`).toBe(true);
      }
    });
  });
}
