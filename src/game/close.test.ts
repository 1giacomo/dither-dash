import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W, STEP } from '../core/constants';
import { touches } from '../core/geometry';
import type { Collider, World } from '../core/types';
import { area, deadlyParts, hazard, IDLE, park, put, stage } from '../pieces/hazards/test-stage';
import { createPlayer, stepWorld } from '../sim/world';
import { CloseCalls, gapTo, type Miss } from './close';

const box = (over: Partial<Collider> = {}): Collider => ({ x: 100, y: 100, w: 20, h: 20, kind: 'hazard', part: 0, vx: 0, vy: 0, ...over });

/** The player's middle goes from place to place, one per tick, past a saw that stands still. */
function pass(points: readonly (readonly [number, number])[], w: World = still(), calls = new CloseCalls()): Miss[] {
  const out: Miss[] = [];
  for (const [x, y] of points) {
    put(w, x, y);
    w.tick++;
    w.time += STEP;
    const miss = calls.look(w, w.tick * STEP);
    if (miss) out.push(miss);
  }
  return out;
}
const still = (): World => stage('hazard.saw');
const saw = (w: World) => { const c = deadlyParts(w)[0]!; return { x: c.x + c.w / 2, y: c.y + c.h / 2, r: c.h / 2 }; };
/** Along above the saw at 3 px per tick, with so much air in between. */
const over = (w: World, air: number, from = -20, to = 20): [number, number][] => {
  const { x, y, r } = saw(w);
  return Array.from({ length: to - from }, (_, i) => [x + (from + i) * 3, y - r - air - PLAYER_H / 2]);
};

describe('how far away something deadly is', () => {
  it('is 0 exactly where it kills', () => {
    const p = createPlayer({ x: 0, y: 0 });
    for (const round of [false, true]) for (let i = 0; i < 4000; i++) {
      p.x = 80 + (i * 7.31) % 50; p.y = 78 + (i * 3.17) % 50;
      const c = box({ round, w: 24 });
      expect(gapTo(p, c) === 0).toBe(touches({ x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H }, c));
    }
  });
  it('follows the round shape, not the box around it', () => {
    const corner = createPlayer({ x: 100 - PLAYER_W, y: 100 - PLAYER_H });
    expect(gapTo(corner, box())).toBeCloseTo(0, 5);
    expect(gapTo(corner, box({ round: true }))).toBeCloseTo(Math.hypot(10, 10) - 10, 5);
    expect(gapTo(createPlayer({ x: 105, y: 100 - PLAYER_H - 4 }), box({ round: true }))).toBeCloseTo(4, 5);
  });
});

describe('a close call', () => {
  it('is getting past it by a hair, once', () => {
    const w = still(), misses = pass(over(w, 2), w);
    expect(misses).toHaveLength(1);
    expect(Math.abs(misses[0]!.x - saw(w).x)).toBeLessThan(8);
    expect(misses[0]!.vx).toBeCloseTo(180, 0);
  });
  it('is not being a bit further away', () => { const w = still(); expect(pass(over(w, 5), w)).toEqual([]); });
  it('is not dying of it', () => {
    const w = still(), way = over(w, 1.5, -20, 0), { x, y } = saw(w), calls = new CloseCalls();
    expect(pass(way, w, calls)).toEqual([]);
    put(w, x, y); w.player.dead = true; w.tick++;
    expect(calls.look(w, 9)).toBeNull();
  });
  it('is not touching it with a power-up that helps', () => { const w = still(); expect(pass(over(w, -2), w)).toEqual([]); });
  it('is nothing for somebody who walks up to it and stands there, then or later', () => {
    const w = still(), { x, y, r } = saw(w), beside = x - r - 2 - PLAYER_W / 2;
    const up: [number, number][] = Array.from({ length: 20 }, (_, i) => [beside - (19 - i) * 1.6, y]);
    const wait: [number, number][] = Array.from({ length: 60 }, () => [beside, y]);
    const away = [...up].reverse();
    expect(pass([...up, ...wait, ...away], w)).toEqual([]);
  });
  it('is not a saw that comes past somebody who stands still', () => {
    const w = stage('hazard.sawtrack'), r = area(w), calls = new CloseCalls();
    let least = Infinity;
    for (let t = 0; t < 600; t++) {
      put(w, r.x + r.w / 2, r.y - PLAYER_H / 2 - 1);
      w.player.vy = 0;
      stepWorld(w, IDLE);
      put(w, r.x + r.w / 2, r.y - PLAYER_H / 2 - 1);
      least = Math.min(least, ...deadlyParts(w).map(c => gapTo(w.player, c)));
      expect(calls.look(w, w.tick * STEP)).toBeNull();
    }
    expect(least).toBeLessThan(12);
  });
  it('never counts the same hazard twice within a moment, but again after that', () => {
    const w = still(), there = over(w, 2), back = [...there].reverse(), calls = new CloseCalls();
    expect(pass([...there, ...back], w, calls)).toHaveLength(1);
    expect(pass([...there, ...back, ...there], w, calls).length).toBeGreaterThanOrEqual(1);
  });
  it('a new start forgets the old one', () => {
    const w = still(), calls = new CloseCalls();
    pass(over(w, 2, -20, 0), w, calls);
    const next = still(); park(next);
    expect(calls.look(next, 0)).toBeNull();
  });
  it('changes nothing in the world', () => {
    const w = still(); put(w, saw(w).x, saw(w).y - 30);
    const before = JSON.stringify([w.player, hazard(w).state, w.tick]);
    new CloseCalls().look(w, 1);
    expect(JSON.stringify([w.player, hazard(w).state, w.tick])).toBe(before);
  });
});
