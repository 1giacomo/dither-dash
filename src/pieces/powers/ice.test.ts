import { describe, expect, it } from 'vitest';
import { HEIGHT, PLAYER_H, PLAYER_W, STEP, TILE, WIDTH } from '../../core/constants';
import { overlaps, playerRect, touches } from '../../core/geometry';
import { Rng } from '../../core/rng';
import type { Collider, InputFrame, World } from '../../core/types';
import { MAPS } from '../../maps';
import { cloneWorld, createWorld, stepWorld, worldColliders } from '../../sim/world';
import { landmarksOf, PIECES, pieceDef } from '..';
import { area, deadlyParts, floorAt, hazard, IDLE, put, stage, ticks } from '../hazards/test-stage';
import { give, POWER } from './act';
import { DASH, FREEZE } from './kinds';

const keys = (over: Partial<InputFrame>): InputFrame => ({ ...IDLE, ...over });
const LEFT = keys({ left: true }), RIGHT = keys({ right: true });

/** Everything of the piece one bumps into right now. */
const blocks = (w: World): Collider[] => { const { colliders, owners } = worldColliders(w); return colliders.filter((c, i) => owners[i] && c.kind === 'solid'); };
const freeze = (w: World, seconds = 5): void => give(w.player, FREEZE, seconds);
function play(w: World, n: number, input: InputFrame = IDLE): World { for (let t = 0; t < n; t++) stepWorld(w, input); return w; }
/** Waits until it is deadly, with the player far away. */
function deadly(w: World): World {
  for (let t = 0; t < 1200 && !deadlyParts(w).length; t++) play(w, 1);
  expect(deadlyParts(w).length).toBeGreaterThan(0);
  Object.assign(w.player, { dead: false });
  return w;
}
/** Puts the player's feet at (x, y), on top of nothing yet. */
const above = (w: World, x: number, y: number): void => put(w, x, y - PLAYER_H / 2);

describe('a frozen hazard is a block', () => {
  for (const [type, size] of [['hazard.spikeball', TILE], ['hazard.saw', 2 * TILE - 1]] as const) it(`one can stand on it: ${type}`, () => {
    const w = stage(type), r = area(w), mid = r.x + r.w / 2;
    freeze(w);
    const [block] = blocks(w);
    expect(block).toMatchObject({ w: size, h: size, kind: 'solid' });
    expect(block!.round).toBeFalsy();
    above(w, mid, block!.y - 30);
    play(w, 60);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: 1, dead: false });
    expect(w.player.y + PLAYER_H).toBeCloseTo(block!.y, 5);
    // out to the very corner, where a round thing would let them slip off
    w.player.x = block!.x + block!.w - 2;
    play(w, 20);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: 1 });
    expect(w.player.y + PLAYER_H).toBeCloseTo(block!.y, 5);
    // and jump off it like off any other ground
    play(w, 5, keys({ jump: true }));
    expect(w.player.grounded).toBe(false);
    expect(w.player.vy).toBeLessThan(-100);
  });
  it('one bumps into it from below and from the side', () => {
    const w = stage('hazard.saw');
    freeze(w);
    const block = blocks(w)[0]!;
    floorAt(w, block.y + block.h + PLAYER_H + 4);
    above(w, block.x + block.w / 2, block.y + block.h + PLAYER_H + 4);
    play(w, 2);
    let top = w.player.y;
    for (let t = 0; t < 20; t++) { play(w, 1, keys({ jump: true })); top = Math.min(top, w.player.y); }
    expect(top).toBeCloseTo(block.y + block.h, 5);
    floorAt(w, block.y + block.h);
    above(w, block.x - 40, block.y + block.h);
    play(w, 90, RIGHT);
    expect(w.player.x + PLAYER_W).toBeCloseTo(block.x, 5);
  });
  it('one slides down a frozen laser and jumps off it, up and up', () => {
    const w = deadly(stage('hazard.laser', { params: { range: 10 } }));
    freeze(w, 8);
    const beam = blocks(w).find(c => c.part === 1)!;
    expect(beam).toMatchObject({ w: 8, kind: 'solid' });
    put(w, beam.x - PLAYER_W / 2 - 1, beam.y + beam.h - 20);
    play(w, 12, RIGHT);
    expect(w.player).toMatchObject({ wall: 1, sliding: true, dead: false });
    expect(w.player.vy).toBeLessThan(60);
    const from = w.player.y;
    let jumps = 0;
    for (let t = 0; t < 90; t++) jumps += stepWorld(w, keys({ right: true, jump: t % 24 < 14 })).filter(e => e.type === 'walljump').length;
    expect(jumps).toBeGreaterThan(1);
    expect(w.player.y).toBeLessThan(from);
    expect(w.player.dead).toBe(false);
  });
  it('one walks along a laser that points to the side', () => {
    const w = deadly(stage('hazard.laser', { rot: 1, params: { range: 8 } }));
    freeze(w);
    const beam = blocks(w).find(c => c.part === 1)!;
    above(w, beam.x + 20, beam.y - 4);
    play(w, 40, RIGHT);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: 1, groundPart: 1 });
    expect(w.player.x).toBeGreaterThan(beam.x + 50);
  });
  it('a laser that is off is nothing', () => {
    const w = stage('hazard.laser', { rot: 1, params: { range: 8 } }), r = area(w);
    expect(deadlyParts(w)).toEqual([]);
    freeze(w);
    expect(blocks(w).map(c => c.part)).toEqual([0]); // what it hangs on is always there
    above(w, r.x + 60, r.y);
    play(w, 40);
    expect(w.player.y).toBeGreaterThan(r.y + r.h);
    expect(w.player.dead).toBe(false);
  });
  it('holds for everything that kills, wherever it kills', () => {
    for (const def of PIECES) {
      const w = stage(def.type), seen = { deadly: 0, solid: 0 };
      for (let t = 0; t < 600; t += 7) {
        play(w, 7);
        const cold = cloneWorld(w), kills = deadlyParts(w);
        freeze(cold);
        const now = worldColliders(cold), solid = blocks(cold);
        expect(now.colliders.some(c => c.kind === 'hazard'), def.type).toBe(false);
        for (const c of kills) {
          seen.deadly++;
          // the crusher looks ahead: what kills below it is not there yet
          if (def.type === 'hazard.crusher') continue;
          expect(solid.some(s => s.part === c.part && s.x <= c.x && s.y <= c.y && s.x + s.w >= c.x + c.w && s.y + s.h >= c.y + c.h), def.type).toBe(true);
          seen.solid++;
        }
      }
      if (def.role === 'hazard' && def.type !== 'hazard.trapblock') expect(seen.deadly, def.type).toBeGreaterThan(0);
    }
  });
  it('the void stays the void', () => {
    const w = stage('hazard.saw');
    w.base = [{ x: 0, y: 200, w: WIDTH, h: HEIGHT - 200, kind: 'hazard', part: 0, vx: 0, vy: 0 }];
    freeze(w);
    put(w, 40, 150);
    const events = [];
    for (let t = 0; t < 60; t++) events.push(...stepWorld(w, IDLE));
    expect(events.filter(e => e.type === 'die')).toMatchObject([{ cause: 'void' }]);
  });
  it('picking it up in the very moment one touches a saw is in time', () => {
    const w = stage('hazard.saw'), saw = hazard(w), r = area(w);
    const def = pieceDef('power.freeze'), piece = { ...saw.piece, id: 2, type: def.type, cols: 1, rows: 1, params: { amount: 3 } };
    w.pieces.push({ piece, def, state: def.create(piece) });
    put(w, r.x + 8, r.y + 8);
    play(w, 1);
    expect(w.player).toMatchObject({ power: FREEZE, dead: false });
  });
});

describe('the moment it freezes', () => {
  /** Hazards of every kind, small and large, at some moment of what they do. */
  function* scenes(count: number, seed: number): Generator<{ w: World; rng: Rng; name: string }> {
    const rng = new Rng(seed), defs = PIECES.filter(d => deadlyRole(d.type));
    for (let i = 0; i < count; i++) {
      const def = defs[i % defs.length]!, { min, max } = { min: def.minSize ?? def.size, max: def.maxSize ?? def.size };
      const w = stage(def.type, { rot: rng.pick(def.rotations ?? [0]), cols: rng.int(min.cols, max.cols), rows: rng.int(min.rows, max.rows) });
      play(w, rng.int(0, 240));
      if (!deadlyParts(w).length) continue;
      yield { w, rng, name: `${def.type} ${i}` };
    }
  }
  const deadlyRole = (type: string) => pieceDef(type).role === 'hazard' || type === 'gadget.blackhole';

  it('pushes, squashes and moves nobody, wherever they are, and never lets them deeper in', () => {
    let inside = 0;
    for (const { w, rng, name } of scenes(2000, 5)) {
      const c = rng.pick(deadlyParts(w)), solid = blocks(w);
      put(w, rng.range(c.x - 8, c.x + c.w + 8), rng.range(c.y - 10, c.y + c.h + 10));
      const p = w.player, me = playerRect(p);
      if (solid.some(s => overlaps(me, s))) continue; // nobody can be in there
      p.vx = rng.range(-150, 150); p.vy = rng.range(-300, 300);
      const at = { x: p.x, y: p.y };
      freeze(w);
      if (blocks(cloneFar(w)).some(s => overlaps(me, s))) inside++;
      // not by a pixel before they move
      expect(blocks(w).some(s => overlaps({ x: at.x + 0.02, y: at.y + 0.02, w: PLAYER_W - 0.04, h: PLAYER_H - 0.04 }, s)), name).toBe(false);
      for (let t = 0; t < 60 && p.y < HEIGHT - 8; t++) { // there is no ground on this stage
        const x = p.x, y = p.y;
        if (t % 8 === 0) Object.assign(at, { dir: rng.int(-1, 1), jump: rng.chance(0.4) });
        const { dir, jump } = at as unknown as { dir: number; jump: boolean };
        const events = stepWorld(w, keys({ left: dir < 0, right: dir > 0, jump }));
        expect(events.find(e => e.type === 'die'), name).toBeUndefined();
        // no further than they can move in a tick, a small step up included
        expect(Math.abs(p.x - x), name).toBeLessThan(7);
        expect(Math.abs(p.y - y), name).toBeLessThan(8);
        expect(blocks(w).some(s => overlaps({ x: p.x + 0.05, y: p.y + 0.05, w: PLAYER_W - 0.1, h: PLAYER_H - 0.1 }, s)), name).toBe(false);
      }
    }
    expect(inside).toBeGreaterThan(100);
  });
  /** The same world with the player out of the way, to see the ice in its full size. */
  const cloneFar = (w: World): World => { const far = cloneWorld(w); far.player.x = -500; return far; };

  it('nobody is stuck in the ice: out the way they came, or up', () => {
    let tried = 0;
    for (const { w, rng, name } of scenes(1000, 11)) {
      const c = rng.pick(deadlyParts(w));
      put(w, rng.range(c.x, c.x + c.w), rng.range(c.y, c.y + c.h));
      const before = cloneWorld(w);
      before.player.x = -500;
      if (blocks(before).some(s => overlaps(playerRect(w.player), s))) continue;
      freeze(w, 8);
      const full = blocks(cloneFar(w)), out = (q: World) => !full.some(s => overlaps({ x: q.player.x + 0.05, y: q.player.y + 0.05, w: PLAYER_W - 0.1, h: PLAYER_H - 0.1 }, s));
      const free = [LEFT, RIGHT, IDLE].some(dir => [false, true].some(jump => {
        const q = cloneWorld(w);
        for (let t = 0; t < 120; t++) { if (out(q)) return true; stepWorld(q, { ...dir, jump: jump && t % 30 < 20 }); }
        return out(q);
      }));
      expect(free, name).toBe(true);
      tried++;
    }
    expect(tried).toBeGreaterThan(80);
  });
  it('whoever is a little too low on the edge of it still stands on it', () => {
    const w = stage('hazard.spikeball');
    freeze(w);
    const { x, y } = blocks(w)[0]!;
    above(w, x + TILE / 2, y + 3);
    play(w, 30);
    expect(w.player.grounded).toBe(true);
    expect(w.player.y + PLAYER_H).toBeCloseTo(y + 3, 5);
    // after a jump it is there in full
    play(w, 6, keys({ jump: true }));
    play(w, 60);
    expect(w.player.y + PLAYER_H).toBeCloseTo(y, 5);
  });
});

describe('the moment it thaws', () => {
  it('whoever stands on it falls in, shines for a while, and has time to get out', () => {
    // as large as they get, with ground right below: the worst place to be. A person takes a moment to notice
    const NOTICE = 0.25;
    let tried = 0;
    for (const def of PIECES.filter(d => d.role === 'hazard')) for (const ground of [true, false]) {
      const w = stage(def.type, { cols: (def.maxSize ?? def.size).cols, rows: (def.maxSize ?? def.size).rows, params: def.type === 'hazard.sawtrack' ? { blade: 2.5 } : {} });
      for (let t = 0; t < 600 && !deadlyParts(w).length; t++) play(w, 1);
      if (!deadlyParts(w).length) continue; // the trap waits for somebody
      Object.assign(w.player, { dead: false });
      freeze(w, 0.6);
      const block = blocks(w).filter(c => deadlyParts(w).some(d => d.part === c.part)).sort((a, b) => a.y - b.y)[0];
      if (!block) continue;
      const r = area(w);
      if (ground) floorAt(w, Math.max(r.y + r.h, block.y + block.h - 2));
      above(w, block.x + block.w / 2, block.y - 1);
      while (w.player.power) play(w, 1);
      const saved = [-1, 1].some(dir => [false, true].some(jump => {
        const q = play(cloneWorld(w), ticks(NOTICE));
        for (let t = 0; t < ticks(1.6); t++) {
          const died = stepWorld(q, keys({ left: dir < 0, right: dir > 0, run: true, jump })).find(e => e.type === 'die');
          if (died) return died.type === 'die' && died.cause === 'void'; // there is nothing below, but the hazard let go of them
        }
        return true;
      }));
      expect(saved, `${def.type} ${ground ? 'on the ground' : 'in the air'}`).toBe(true);
      tried++;
    }
    expect(tried).toBeGreaterThan(20);
  });
  it('it is deadly again, but not before the time is over', () => {
    const w = stage('hazard.saw', { cols: 4, rows: 4 }), r = area(w);
    floorAt(w, r.y + r.h);
    freeze(w, 0.2);
    above(w, r.x + r.w / 2, blocks(w)[0]!.y);
    while (w.player.power) play(w, 1);
    play(w, ticks(POWER.grace) - 2);
    expect(w.player.dead).toBe(false);
    expect(deadlyParts(w).some(c => touches(playerRect(w.player), c))).toBe(true);
    play(w, 5);
    expect(w.player.dead).toBe(true);
  });
  it('somebody at its side is not carried along, also when something else is picked up', () => {
    const w = deadly(stage('hazard.sawtrack'));
    freeze(w);
    const block = blocks(w)[0]!;
    floorAt(w, block.y + block.h);
    above(w, block.x - PLAYER_W / 2, block.y + block.h);
    play(w, 20, RIGHT);
    expect(w.player.x + PLAYER_W).toBeCloseTo(block.x, 5);
    give(w.player, DASH, 1);
    const { x } = w.player;
    play(w, 10);
    expect(Math.abs(w.player.x - x)).toBeLessThan(1);
    expect(w.player.dead).toBe(false);
    expect(w.player.safe).toBeCloseTo(POWER.grace - 10 * STEP, 5);
  });
});

describe('the machines of the maps', () => {
  /** In something solid by more than `deep` px, the ground of the map included. */
  const stuck = (w: World, deep: number): boolean => worldColliders(w).colliders.some(c => c.kind === 'solid' && overlaps({ x: w.player.x + deep, y: w.player.y + deep, w: PLAYER_W - 2 * deep, h: PLAYER_H - 2 * deep }, c));
  for (const map of MAPS.filter(m => m.landmarks?.length)) it(`stop, and only the void hurts: ${map.id}`, () => {
    const rng = new Rng(3), w = createWorld({ mapId: map.id, seed: 1, difficulty: 0.5, start: map.starts[0]!, goal: { col: -9, row: -9 }, pieces: landmarksOf(map) });
    let tried = 0, onTheSea = 0;
    for (let i = 0; i < 60; i++) {
      // out of the way, until it is somewhere else
      for (let t = rng.int(5, 90); t > 0; t--) { Object.assign(w.player, { x: -300, y: 0, vy: 0, dead: false }); stepWorld(w, IDLE); }
      const q = cloneWorld(w), rt = rng.pick(q.pieces), r = rt.def.reach(rt.piece), p = q.player;
      Object.assign(p, { x: rng.range(Math.max(0, r.x - 20), Math.min(WIDTH - PLAYER_W, r.x + r.w)), y: rng.range(Math.max(0, r.y - 30), Math.min(HEIGHT - 20, r.y + r.h)), vx: rng.range(-150, 150), vy: rng.range(-300, 300) });
      if (stuck(q, 0)) continue; // nobody can be in there
      freeze(q, 1.5);
      tried++;
      let input = IDLE;
      for (let t = 0; p.power && !p.dead; t++) {
        if (t % 10 === 0) { const dir = rng.int(-1, 1); input = keys({ left: dir < 0, right: dir > 0, jump: rng.chance(0.4) }); }
        const { x, y } = p, died = stepWorld(q, input).find(e => e.type === 'die');
        if (died) { expect(died).toMatchObject({ cause: 'void' }); break; }
        expect(Math.abs(p.x - x)).toBeLessThan(7);
        expect(Math.abs(p.y - y)).toBeLessThan(8);
        expect(stuck(q, 0.05)).toBe(false);
        if (p.grounded && map.id === 'low-tide' && p.groundPart === 2) onTheSea++;
      }
    }
    expect(tried).toBeGreaterThan(20);
    if (map.id === 'low-tide') expect(onTheSea).toBeGreaterThan(100);
  });
});
