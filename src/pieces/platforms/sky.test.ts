import { describe, expect, it } from 'vitest';
import { HEIGHT, PLAYER_H, TILE } from '../../core/constants';
import { occupied, pieceDef } from '..';
import { feet, keys, place, putPlayer, run, solids, worldOf } from './testing';

const TYPES = ['block.fence', 'block.ceiling'] as const;

describe('what closes the sky', () => {
  for (const type of TYPES) {
    it(`${type} hangs from the top edge, wherever it is put`, () => {
      for (const row of [0, 4]) {
        const piece = place(type, {}, { row }), low = (row + piece.rows) * TILE;
        expect(occupied(piece)).toEqual([{ x: piece.col * TILE, y: 0, w: piece.cols * TILE, h: low }]);
        const [c] = solids(worldOf(piece));
        expect(c!.y).toBeLessThan(-10 * HEIGHT);
        expect(c!.y + c!.h).toBe(low);
      }
    });
    it(`${type} lets nobody past above the screen, but below`, () => {
      const piece = place(type, {}, { row: 0 }), left = piece.col * TILE, right = left + piece.cols * TILE, low = piece.rows * TILE;
      for (const y of [-600, -100, -20, low - 4]) {
        const w = worldOf(piece);
        putPlayer(w, left - 12, y);
        run(w, 0.5, keys({ right: true, run: true }), () => { w.player.y = y - PLAYER_H; w.player.vy = 0; });
        expect(w.player.x, `at ${y}`).toBeLessThan(left);
      }
      const w = worldOf(piece);
      putPlayer(w, left - 12, low + PLAYER_H + 2);
      run(w, 1.2, keys({ right: true, run: true }), () => { w.player.y = low + 2; w.player.vy = 0; });
      expect(w.player.x).toBeGreaterThan(right);
      expect(feet(w)).toBeGreaterThan(low);
    });
  }
  it('is never picked at random', () => { for (const type of TYPES) expect(pieceDef(type).sky).toBe(true); });
});
