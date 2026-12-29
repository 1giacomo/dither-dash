import { describe, expect, it } from 'vitest';
import { HEIGHT, PLAYER_H } from '../../core/constants';
import type { Level } from '../../core/types';
import { layOut, openPlaces, standOn, Walker, type World } from './board';

const level = { mapId: 'first-light', seed: 1, difficulty: 0, start: { col: 0, row: 0 }, goal: { col: 1, row: 1 }, pieces: [] } as Level;
const world = (mapId: string, n: number): World => ({ mapId, name: mapId, stages: Array.from({ length: n }, (_, i) => ({ id: `${mapId}-${i + 1}`, name: `${i}`, level })) });
const journey = layOut([world('a', 8), world('b', 4), world('c', 8)]);

describe('the board', () => {
  it('has a place for every level, from left to right, and nothing on top of each other', () => {
    expect(journey.places.map(p => p.stage.id)).toEqual(['a', 'b', 'c'].flatMap((m, i) => Array.from({ length: [8, 4, 8][i]! }, (_, n) => `${m}-${n + 1}`)));
    journey.places.forEach((p, i) => {
      const before = journey.places[i - 1];
      if (before) expect(p.box.x).toBeGreaterThan(before.box.x + before.box.w);
      expect(standOn(p).y).toBeGreaterThan(40);
      expect(p.box.y + p.box.h).toBeLessThan(HEIGHT - 56);
      const land = journey.lands[p.world]!;
      expect(p.box.x >= land.x && p.box.x + p.box.w <= land.x + land.w).toBe(true);
    });
  });
  it('opens up as one gets on, and one hard level never blocks the way', () => {
    const open = (done: string) => openPlaces([...done].map(d => d === 'x')).map(o => (o ? 'o' : '.')).join('');
    expect(open('......')).toBe('ooo...');
    expect(open('x.....')).toBe('oooo..');
    expect(open('..x...')).toBe('oooo..');
    expect(open('...xx.')).toBe('ooooo.');
    expect(open('xxxxxx')).toBe('oooooo');
  });
});

describe('walking on it', () => {
  const step = (w: Walker, s: number) => { for (let t = 0; t < s; t += 1 / 60) w.step(1 / 60); };
  it('goes from place to place and arrives', () => {
    const w = new Walker(journey.places, 0);
    w.go(2);
    step(w, 0.1);
    expect(w.moving).toBe(true);
    step(w, 1);
    expect([w.at, w.moving, w.pos.y]).toEqual([2, false, journey.places[2]!.box.y - PLAYER_H]);
  });
  it('turns around on the way without leaving it', () => {
    const w = new Walker(journey.places, 3);
    w.go(6); step(w, 0.4); w.go(1);
    let last = w.pos;
    for (let i = 0; i < 200; i++) {
      w.step(1 / 60);
      const now = w.pos;
      expect(Math.hypot(now.x - last.x, now.y - last.y)).toBeLessThan(30);
      last = now;
    }
    expect([w.at, w.facing]).toEqual([1, -1]);
  });
  it('hurries when it is far, and never leaves the board', () => {
    const w = new Walker(journey.places, 0);
    w.go(99); step(w, 3.5);
    expect(w.at).toBe(journey.places.length - 1);
    w.go(-5); step(w, 3.5);
    expect(w.at).toBe(0);
  });
});
