import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { PLAYER_H, WIDTH } from '../../core/constants';
import type { Level, View, World } from '../../core/types';
import { MAPS } from '../../maps';
import { cloneWorld, createWorld, stepWorld, worldColliders } from '../../sim/world';
import { makePiece } from '..';
import { IDLE } from '../hazards/test-stage';
import { give } from './act';
import { drawFrost } from './aura';
import { FREEZE } from './kinds';

/** Remembers which pixels are painted, and how often it was wiped. All that the frost needs of a canvas. */
class Pixels {
  readonly painted = new Set<number>();
  width = 0; height = 0; fillStyle: unknown = ''; wiped = 0;
  get canvas(): this { return this; }
  getContext(): CanvasRenderingContext2D { return this as unknown as CanvasRenderingContext2D; }
  save(): void {}
  restore(): void {}
  translate(): void {}
  createPattern(): string { return 'pattern'; }
  clearRect(): void { this.painted.clear(); this.wiped++; }
  fillRect(x: number, y: number, w: number, h: number): void { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if (a >= 0 && a < WIDTH) this.painted.add(b * WIDTH + a); }
  getImageData(_x: number, _y: number, w: number, h: number): { data: Uint8ClampedArray } { return { data: new Uint8ClampedArray(w * h * 4) }; }
  drawImage(from: Pixels): void { for (const p of from.painted) this.painted.add(p); }
}
const sheets: Pixels[] = [];
beforeAll(() => { vi.stubGlobal('document', { createElement: () => { const p = new Pixels(); sheets.push(p); return p; } }); });
afterAll(() => { vi.unstubAllGlobals(); });

const view: View = { time: 0, calm: false };
/** Every pixel of the frost, in the order of the level. */
function frost(w: World): string {
  const g = new Pixels();
  drawFrost(g.getContext(), w, view);
  return [...g.painted].sort((a, b) => a - b).join();
}
const wiped = (): number => sheets.reduce((sum, s) => sum + s.wiped, 0);

// A lift that takes along whoever stands on it, and a block that gets its spikes out when it is touched
const level: Level = {
  mapId: MAPS[0]!.id, seed: 1, difficulty: 0.5, start: { col: 1, row: 1 }, goal: { col: 38, row: 1 },
  pieces: [{ ...makePiece('platform.lift', 1, 10, 9), id: 1 }, { ...makePiece('hazard.trapblock', 2, 22, 6), id: 2 }],
};
const FROM = 30, LONG = 40;
/** A try in which the player stands on this piece, or on none, until everything freezes. */
function attempt(from: World | null, on: number): World {
  const w = from ? cloneWorld(from) : createWorld(level), top = worldColliders(w).colliders.find((_, i) => worldColliders(w).owners[i] === on);
  for (let t = 0; t < LONG; t++) {
    const { colliders, owners } = worldColliders(w), under = top && colliders[owners.indexOf(on)];
    Object.assign(w.player, under ? { x: under.x + under.w / 2 - 5, y: under.y - PLAYER_H, vx: 0, vy: 0 } : { x: 5, y: 5, vx: 0, vy: 0 });
    stepWorld(w, IDLE);
    w.player.dead = false;
  }
  give(w.player, FREEZE, 3);
  return w;
}

it('is not the one of an earlier try that froze at the same moment', () => {
  const flag = createWorld(level);
  for (let t = 0; t < FROM; t++) stepWorld(flag, IDLE);
  // from the start, and from the flag of the practice mode
  for (const from of [null, flag]) for (const on of [1, 2]) {
    const before = attempt(from, on), after = attempt(from, 0), other = createWorld(level);
    expect(after.level).toBe(before.level);
    expect(after.time).toBe(before.time);
    const old = frost(before), now = frost(after);
    // what it has to be: painted anew for sure, because another moment came in between
    give(other.player, FREEZE, 3);
    frost(other);
    const name = `${from ? 'from the flag' : 'from the start'}, on ${on === 1 ? 'the lift' : 'the spikes'}`;
    expect(now === frost(after), name).toBe(true);
    expect(now === old, name).toBe(false);
  }
});
it('is painted once for as long as everything stands still', () => {
  const w = attempt(null, 1), first = frost(w), times = wiped();
  for (let t = 0; t < 30; t++) { stepWorld(w, IDLE); expect(frost(w) === first).toBe(true); }
  expect(first.length).toBeGreaterThan(100);
  expect(wiped()).toBe(times);
});
