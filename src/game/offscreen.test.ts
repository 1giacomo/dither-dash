import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../characters';
import { PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import type { PlayerState } from '../core/types';
import { createPlayer } from '../sim/world';
import { drawOffscreen, markerOf } from './offscreen';

const at = (x: number, y: number, over: Partial<PlayerState> = {}): PlayerState => ({ ...createPlayer({ x, y }), ...over });

describe('the marker for a player above the picture', () => {
  it('is there only while nothing of them can be seen', () => {
    expect(markerOf(at(100, -PLAYER_H - 1))).not.toBeNull();
    for (const y of [-PLAYER_H + 1, 0, 100, 400]) expect(markerOf(at(100, y)), `y = ${y}`).toBeNull();
    for (const over of [{ dead: true }, { finished: true }]) expect(markerOf(at(100, -60, over))).toBeNull();
  });
  it('is right below them, but never cut off at the side', () => {
    expect(markerOf(at(100.4, -60))!.x).toBe(100 + PLAYER_W / 2);
    for (const x of [0, WIDTH - PLAYER_W]) {
      const m = markerOf(at(x, -60))!;
      expect(m.x).toBeGreaterThanOrEqual(10);
      expect(m.x).toBeLessThanOrEqual(WIDTH - 10);
    }
  });
  it('counts the tiles', () => {
    const tiles = [0, 1, 2, 3].map(n => markerOf(at(100, -PLAYER_H - n * TILE - 3))!.tiles);
    expect(tiles).toEqual([1, 2, 3, 4]);
    expect(markerOf(at(100, -4000))!.tiles).toBeLessThan(10);
  });
  it('draws whole pixels, all inside the picture, and nothing when they are back', () => {
    const drawn = (p: PlayerState) => {
      const boxes: number[][] = [];
      let clipped = false;
      const g = {
        fillStyle: '', save() {}, beginPath() {}, rect() {}, clip() { clipped = true; }, restore() { clipped = false; },
        fillRect: (...box: number[]) => { if (!clipped) boxes.push(box); },
      } as unknown as CanvasRenderingContext2D;
      drawOffscreen(g, Object.freeze(p), CHARACTERS[0]!, { time: 1, calm: false });
      return boxes;
    };
    for (const x of [0, 77.3, WIDTH - PLAYER_W]) for (const y of [-20.5, -90]) {
      const boxes = drawn(at(x, y));
      expect(boxes.length).toBeGreaterThan(5);
      for (const [l, t, w, h] of boxes as [number, number, number, number][]) {
        expect([l, t, w, h].every(Number.isInteger)).toBe(true);
        expect(Math.min(l, t)).toBeGreaterThanOrEqual(0);
        expect(l + w).toBeLessThanOrEqual(WIDTH);
      }
    }
    expect(drawn(at(100, 30))).toEqual([]);
  });
});
