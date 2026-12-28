import { describe, expect, it } from 'vitest';
import { COLS, ROWS, TILE } from '../src/core/constants';
import { inGrid } from '../src/core/geometry';
import { Rng } from '../src/core/rng';
import type { InputFrame, Level } from '../src/core/types';
import { generate } from '../src/generator';
import { baseAt, MAPS, mapColliders } from '../src/maps';
import { jumpReach, TUNING } from '../src/motion/tuning';
import { makePiece, occupied, PIECES } from '../src/pieces';
import { cloneWorld, createWorld, stepWorld } from '../src/sim/world';

const keys = (over: Partial<InputFrame> = {}): InputFrame =>
  ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });
const level = (pieces: Level['pieces'] = []): Level =>
  ({ mapId: MAPS[0]!.id, seed: 1, difficulty: 0, start: MAPS[0]!.starts[0]!, goal: MAPS[0]!.goals[0]!, pieces });

describe('random numbers', () => {
  it('repeat with the same seed', () => {
    const a = new Rng(7), b = new Rng(7);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(Array.from({ length: 20 }, () => b.next()));
  });
});

describe('every map', () => {
  for (const map of MAPS) it(`${map.name} is well formed`, () => {
    expect(map.base).toHaveLength(ROWS);
    for (const row of map.base) expect(row).toMatch(new RegExp(`^[#=.~]{${COLS}}$`));
    expect(map.starts.length).toBeGreaterThan(0);
    expect(map.goals.length).toBeGreaterThan(0);
    for (const t of [...map.starts, ...map.goals]) {
      expect(baseAt(map, t.col, t.row), 'marker tile is empty').toBe('.');
      expect('#=', 'marker stands on ground').toContain(baseAt(map, t.col, t.row + 1));
    }
    const solid = mapColliders(map).filter(c => c.kind === 'solid').reduce((sum, c) => sum + (c.w * c.h) / TILE ** 2, 0);
    expect(solid, 'colliders cover exactly the # tiles').toBe(map.base.join('').split('#').length - 1);
  });
});

describe('every piece', () => {
  it('has its own type', () => expect(new Set(PIECES.map(p => p.type)).size).toBe(PIECES.length));
  for (const def of PIECES) for (const rot of def.rotations ?? [0]) it(`${def.type} at rotation ${rot} keeps the contract`, () => {
    const piece = { ...makePiece(def.type, 1, 12, 8, rot) };
    if (rot % 2) [piece.cols, piece.rows] = [piece.rows, piece.cols];
    const world = createWorld(level([piece])), rt = world.pieces[0]!, reach = def.reach(piece), places = occupied(piece);
    for (let i = 0; i < 600; i++) {
      stepWorld(world, keys());
      for (const c of def.colliders(rt)) {
        expect([c.x, c.y, c.w, c.h, c.vx, c.vy].every(Number.isFinite)).toBe(true);
        expect(c.x).toBeGreaterThanOrEqual(reach.x - 0.01);
        expect(c.y).toBeGreaterThanOrEqual(reach.y - 0.01);
        expect(c.x + c.w).toBeLessThanOrEqual(reach.x + reach.w + 0.01);
        expect(c.y + c.h).toBeLessThanOrEqual(reach.y + reach.h + 0.01);
        expect(places.some(r => c.x >= r.x - 0.01 && c.y >= r.y - 0.01 && c.x + c.w <= r.x + r.w + 0.01 && c.y + c.h <= r.y + r.h + 0.01),
          'every collider stays in one of the places it occupies').toBe(true);
      }
    }
    for (const v of Object.values(rt.state)) expect(['number', 'boolean']).toContain(typeof v);
  });
});

describe('the simulation', () => {
  it('gives the same result for the same inputs, also from a copy', () => {
    const a = createWorld(generate({ map: MAPS[0]!, seed: 5, difficulty: 0.5 }));
    const play = (w: typeof a) => { for (let i = 0; i < 240; i++) stepWorld(w, keys({ right: i % 50 < 40, jump: i % 45 < 12, run: true })); return w; };
    for (let i = 0; i < 30; i++) stepWorld(a, keys({ right: true }));
    const b = cloneWorld(a);
    play(a); play(b);
    expect(b.player).toEqual(a.player);
    expect(b.pieces.map(p => p.state)).toEqual(a.pieces.map(p => p.state));
  });
  it('lets the player land, walk and jump about as high as promised', () => {
    const w = createWorld(level());
    for (let i = 0; i < 30; i++) stepWorld(w, keys());
    expect(w.player.grounded).toBe(true);
    const floor = w.player.y;
    let top = floor;
    for (let i = 0; i < 60; i++) { stepWorld(w, keys({ jump: true })); top = Math.min(top, w.player.y); }
    expect((floor - top) / TILE).toBeGreaterThan(3);
    expect((floor - top) / TILE).toBeLessThan(3.5);
  });
  it('kills a player who falls into the void', () => {
    const w = createWorld(level());
    for (let i = 0; i < 400 && !w.player.dead; i++) stepWorld(w, keys({ right: true }));
    expect(w.player.dead).toBe(true);
  });
  it('knows how far a jump goes', () => {
    expect(jumpReach(0, true)!).toBeGreaterThan(jumpReach(0, false)!);
    expect(jumpReach(5 * TILE, true)).toBeNull();
    expect(TUNING.run).toBeGreaterThan(TUNING.walk);
  });
});

describe('generated levels', () => {
  for (const map of MAPS) it(`stay inside ${map.name}`, { timeout: 30_000 }, () => {
    for (let seed = 0; seed < 25; seed++) for (const p of generate({ map, seed, difficulty: 0.5 }).pieces) {
      expect(inGrid(p.col, p.row) && inGrid(p.col + p.cols - 1, p.row + p.rows - 1), `${p.type} at ${p.col},${p.row}`).toBe(true);
    }
  });
});
