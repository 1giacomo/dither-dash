import { describe, expect, it } from 'vitest';
import { PLAYER_H as H, PLAYER_W as W, STEP, TILE, WIDTH } from '../core/constants';
import { overlaps, playerRect } from '../core/geometry';
import { Rng } from '../core/rng';
import type { Collider, Contact, InputFrame, PlayerState, Rect, SimEvent, Vec } from '../core/types';
import { createPlayer } from '../sim/world';
import { stepPlayer } from './step-player';
import { airTime, jumpReach, TUNING as T, wallJumpHeight, wallJumpReach } from './tuning';

// ── A small world to try things in ────────────────────────────────────────

const keys = (names = ''): InputFrame => {
  const f: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
  for (const n of names.split(' ')) if (n) f[n as keyof InputFrame] = true;
  return f;
};

type Extra = Partial<Collider> & { piece?: number };
/** Where it is at time t. Its speed follows from that. */
type Path = (t: number) => Rect;
interface Thing { path: Path; extra: Extra }

const at = (x: number, y: number, w: number, h: number): Path => () => ({ x, y, w, h });
const still = (x: number, y: number, w: number, h: number, extra: Extra = {}): Thing => ({ path: at(x, y, w, h), extra });
const moving = (path: Path, extra: Extra = {}): Thing => ({ path, extra });
/** Straight on at this speed, from this place. */
const gliding = (r: Rect, vx: number, vy: number, extra: Extra = {}): Thing =>
  moving(t => ({ ...r, x: r.x + vx * t, y: r.y + vy * t }), extra);

class Scene {
  t = 0;
  player: PlayerState;
  force: Vec = { x: 0, y: 0 };
  contacts: Contact[] = [];
  events: SimEvent[] = [];
  all: SimEvent['type'][] = [];
  constructor(public things: Thing[], x: number, feet: number, over: Partial<PlayerState> = {}) {
    this.player = { ...createPlayer({ x, y: feet - H }), ...over };
  }
  colliders(): Collider[] {
    return this.things.map(({ path, extra }, i) => {
      const now = path(this.t), before = path(this.t - STEP);
      const { piece: _, ...rest } = extra;
      return { ...now, kind: 'solid', part: i, vx: (now.x - before.x) / STEP, vy: (now.y - before.y) / STEP, ...rest };
    });
  }
  step(names = '', times = 1): this {
    for (let i = 0; i < times && !this.player.dead; i++) {
      this.t += STEP;
      const { contacts, events } = stepPlayer(this.player, keys(names), this.colliders(), this.things.map(o => o.extra.piece ?? 0), this.force, STEP);
      this.contacts = contacts;
      this.events = events;
      this.all.push(...events.map(e => e.type));
    }
    return this;
  }
  until(names: string, done: () => boolean, limit = 600): number {
    for (let i = 1; i <= limit; i++) { this.step(names); if (done()) return i; }
    throw new Error(`did not happen within ${limit} ticks`);
  }
  get feet() { return this.player.y + H; }
  get stuck(): boolean {
    const p = playerRect(this.player), inner = { x: p.x + 0.02, y: p.y + 0.02, w: p.w - 0.04, h: p.h - 0.04 };
    return this.colliders().some(c => c.kind === 'solid' && overlaps(inner, c));
  }
  has(side: Contact['side'], part?: number): boolean {
    return this.contacts.some(c => c.side === side && (part === undefined || c.part === part));
  }
}

/** Already standing on the first thing, at rest, however it moves. */
const riding = (things: Thing[], x: number): Scene =>
  new Scene(things, x, things[0]!.path(0).y, { grounded: true, groundPiece: things[0]!.extra.piece ?? 0, groundPart: 0 });

const FLOOR = 200;
const floor = (extra: Extra = {}): Thing => still(0, FLOOR, WIDTH, 40, extra);
/** Standing on a wide floor, already settled. */
const onFloor = (x = 200, ...more: Thing[]): Scene => new Scene([floor(), ...more], x, FLOOR).step('', 2);

// ── Walking ───────────────────────────────────────────────────────────────

describe('on the ground', () => {
  it('reaches walking and running speed within a few ticks, and never goes past them', () => {
    for (const [held, top] of [['right', T.walk], ['right run', T.run]] as const) {
      const s = onFloor(50);
      expect(s.until(held, () => s.player.vx >= top)).toBeLessThanOrEqual(10);
      s.step(held, 30);
      expect(s.player.vx).toBe(top);
    }
  });
  it('knows how long ago the last landing was', () => {
    const s = new Scene([floor()], 200, FLOOR - 30);
    expect(s.step('', 3).player.landed, 'none yet').toBeGreaterThan(100);
    s.until('', () => s.all.includes('land'));
    expect(s.player.landed).toBe(0);
    expect(s.step('right', 30).player.landed, 'walking').toBeCloseTo(0.5, 6);
    expect(s.step('jump', 6).player.landed, 'jumping').toBeCloseTo(0.6, 6);
    s.until('', () => s.player.grounded);
    expect(s.player.landed).toBe(0);
  });
  it('stops and turns at once', () => {
    const s = onFloor(50).step('right run', 30), x = s.player.x;
    expect(s.until('', () => s.player.vx === 0)).toBeLessThanOrEqual(7);
    expect(s.player.x - x).toBeLessThan(9);
    const turning = onFloor(50).step('right run', 30);
    expect(turning.until('left run', () => turning.player.vx < 0)).toBeLessThanOrEqual(4);
  });
  it('turns when the keys flip from one tick to the next, without a moment of standing still', () => {
    for (const run of ['', ' run']) for (const [one, other, sign] of [['right', 'left', -1], ['left', 'right', 1]] as const) {
      const s = onFloor(250).step(one + run, 20);
      s.step(other + run);
      expect(Math.sign(s.player.vx) !== -sign || Math.abs(s.player.vx) < T.run - 35, 'reacts in the first tick').toBe(true);
      expect(s.player.facing).toBe(sign);
      expect(1 + s.until(other + run, () => s.player.vx * sign > 0)).toBeLessThanOrEqual(6);
      expect(s.until(other + run, () => s.player.vx * sign >= (run ? T.run : T.walk))).toBeLessThanOrEqual(9);
    }
  });
  it('slides on ice and grips on sticky ground', () => {
    const slide = (grip: number) => {
      const s = new Scene([floor({ grip })], 50, FLOOR, { vx: T.run }).step('', 1);
      s.player.vx = T.run;
      const x = s.player.x;
      s.until('', () => s.player.vx === 0);
      return s.player.x - x;
    };
    expect(slide(0.1)).toBeGreaterThan(4 * TILE);
    expect(slide(1)).toBeLessThan(TILE);
    expect(slide(2)).toBeLessThan(slide(1));
    const s = new Scene([floor({ grip: 0.1 })], 50, FLOOR).step('', 1);
    expect(s.until('right', () => s.player.vx >= T.walk)).toBeGreaterThan(30);
  });
  it('is carried by a conveyor, and can walk against it', () => {
    const s = riding([floor({ belt: 60 })], 100), x = s.player.x;
    s.step('', 60);
    expect(s.player.x - x).toBeCloseTo(60, 3);
    expect(s.player.vx, 'standing still on the belt').toBe(0);
    const from = s.step('left', 30).player.x;
    s.step('left', 60);
    expect(from - s.player.x).toBeCloseTo(T.walk - 60, 3);
  });
  it('keeps its speed going from the floor onto a conveyor', () => {
    const s = new Scene([still(0, FLOOR, 200, 40), still(200, FLOOR, 300, 40, { belt: 80 })], 150, FLOOR).step('right', 20);
    const speeds: number[] = [];
    for (let i = 0; i < 40; i++) { const x = s.player.x; s.step('right'); speeds.push(s.player.x - x); }
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]! - speeds[i - 1]!).toBeGreaterThan(-1e-6); // never held back
    expect(speeds.at(-1)! / STEP).toBeCloseTo(T.walk + 80, 3);
  });
  it('stops at walls and at the border of the level', () => {
    const s = onFloor(200, still(260, FLOOR - 40, 20, 40)).step('right run', 60);
    expect(s.player.x).toBeCloseTo(260 - W, 6);
    expect(s.player.vx).toBe(0);
    expect(s.has('right', 1)).toBe(true);
    expect(onFloor(20).step('left run', 60).player.x).toBe(0);
    expect(onFloor(480).step('right run', 60).player.x).toBe(WIDTH - W);
  });
  it('runs over small lips without slowing down, but not over real steps', () => {
    for (const lip of [1, 2, 3]) {
      const s = onFloor(150, still(230, FLOOR - lip, 60, 40)).step('right run', 20);
      for (let i = 0; i < 60; i++) {
        const x = s.player.x;
        s.step('right run');
        expect(s.player.x - x, `lip of ${lip}`).toBeCloseTo(T.run * STEP, 6);
        expect(s.player.grounded).toBe(true);
      }
    }
    expect(onFloor(150, still(230, FLOOR - 5, 60, 40)).step('right run', 80).player.x).toBeCloseTo(230 - W, 6);
  });
  it('does not climb a lip under a low ceiling', () => {
    const s = onFloor(150, still(230, FLOOR - 3, 60, 40), still(230, FLOOR - 3 - H - 10 + 9, 60, 10)).step('right run', 80);
    expect(s.player.x).toBeCloseTo(230 - W, 6);
    expect(s.stuck).toBe(false);
  });
  it('runs across the seams between boxes', () => {
    const tiles = Array.from({ length: 30 }, (_, i) => still(i * 16, FLOOR, 16, 16));
    const s = new Scene(tiles, 20, FLOOR).step('right run', 20);
    for (let i = 0; i < 120; i++) { const x = s.player.x; s.step('right run'); expect(s.player.x - x).toBeCloseTo(T.run * STEP, 6); }
    expect(s.all).toEqual(['land']);
  });
});

// ── Jumping ───────────────────────────────────────────────────────────────

/** Highest point above the floor. */
const heightOf = (s: Scene, held: (tick: number) => string, ticks = 60): number => {
  const y = s.player.y;
  let top = y;
  for (let i = 0; i < ticks; i++) { s.step(held(i)); top = Math.min(top, s.player.y); }
  return y - top;
};

describe('jumping', () => {
  it('goes exactly as high as promised', () => {
    expect(heightOf(onFloor(), () => 'jump')).toBeGreaterThan(3.3 * TILE - 0.6);
    expect(heightOf(onFloor(), () => 'jump')).toBeLessThan(3.3 * TILE + 0.6);
  });
  it('goes higher the longer the key is held', () => {
    const heights = [1, 4, 8, 12, 16, 24].map(ticks => heightOf(onFloor(), i => (i < ticks ? 'jump' : '')));
    for (let i = 1; i < heights.length; i++) expect(heights[i]!).toBeGreaterThan(heights[i - 1]! + 2);
    expect(heights[0]!).toBeLessThan(1.1 * TILE);
  });
  it('hangs a moment at the top while the key is held', () => {
    const near = (held: (vy: number) => string) => {
      const s = onFloor();
      let ticks = 0;
      for (let i = 0; i < 50; i++) { s.step(held(s.player.vy)); if (Math.abs(s.player.vy) < T.hang && !s.player.grounded) ticks++; }
      return ticks;
    };
    expect(near(() => 'jump')).toBeGreaterThanOrEqual(7);
    expect(near(vy => (vy > -T.hang && vy < 0 ? '' : 'jump'))).toBeLessThan(near(() => 'jump'));
  });
  it('takes as long and goes as far as tuning.ts tells the generator', () => {
    for (const rise of [-120, -40, 0, 24, 48]) for (const run of ['', ' run']) {
      const s = new Scene([still(0, FLOOR, 120, 40), still(120, FLOOR - rise, 400, 6, { kind: 'oneway' })], 60, FLOOR).step('', 2);
      s.step('right' + run, 12);
      const x = s.player.x;
      const ticks = s.until('right jump' + run, () => s.player.grounded);
      expect(Math.abs(ticks * STEP - airTime(rise)!), `time for ${rise}`).toBeLessThan(1.6 * STEP);
      expect(Math.abs(s.player.x - x - jumpReach(rise, !!run)!)).toBeLessThan(5);
    }
    expect(airTime(60)).toBeNull();
  });
  it('remembers a jump pressed just before landing', () => {
    const land = new Scene([floor()], 200, FLOOR - 40), ticks = land.until('', () => land.player.grounded);
    for (const [early, jumps] of [[2, true], [5, true], [12, false]] as const) {
      const s = new Scene([floor()], 200, FLOOR - 40).step('', ticks - early).step('jump', early + 4);
      expect(s.all.includes('jump'), `${early} ticks early`).toBe(jumps);
    }
  });
  it('still allows a jump just after running off an edge', () => {
    for (const [late, jumps] of [[1, true], [4, true], [9, false]] as const) {
      const s = new Scene([still(0, FLOOR, 200, 40)], 120, FLOOR).step('', 2);
      s.until('right run', () => !s.player.grounded);
      s.step('right run', late - 1).step('right run jump', 2);
      expect(s.all.includes('jump'), `${late} ticks late`).toBe(jumps);
    }
  });
  it('jumps once per press', () => {
    const s = onFloor().step('jump', 200);
    expect(s.all.filter(e => e === 'jump')).toHaveLength(1);
    s.step('').step('jump', 100);
    expect(s.all.filter(e => e === 'jump')).toHaveLength(2);
  });
  it('keeps its speed when running off an edge', () => {
    const s = new Scene([still(0, FLOOR, 200, 40)], 120, FLOOR).step('', 2);
    s.until('right run', () => !s.player.grounded);
    s.step('right run', 20);
    expect(s.player.vx).toBe(T.run);
    s.step('right', 6);
    expect(s.player.vx, 'letting go of run in the air costs little').toBeGreaterThan(T.run * 0.85);
  });
  it('can be steered in the air', () => {
    const s = onFloor().step('right run', 20).step('right run jump', 4);
    expect(s.until('left run jump', () => s.player.vx < 0)).toBeLessThanOrEqual(8);
  });
});

describe('ceilings', () => {
  const ceiling = (x: number, w = 60) => still(x, FLOOR - 50, w, 16);
  it('lets a jump slip around an edge that is only just in the way', () => {
    for (const over of [1, 2.5, 4]) {
      const right = heightOf(onFloor(200, ceiling(200 + W - over)), () => 'jump');
      const left = heightOf(onFloor(200, ceiling(200 - 60 + over)), () => 'jump');
      expect(right, `${over} px on the right`).toBeGreaterThan(50);
      expect(left, `${over} px on the left`).toBeGreaterThan(50);
    }
  });
  it('stops a jump that is really below it', () => {
    const s = onFloor(200, ceiling(200 + W - 6));
    s.until('jump', () => s.has('top', 1));
    expect(s.player.vy).toBe(0);
    expect(s.player.y).toBeCloseTo(FLOOR - 34, 6);
    expect(s.player.x).toBe(200);
  });
  it('does not slip into the next box of the same ceiling', () => {
    const s = onFloor(200, ceiling(143), ceiling(203));
    s.until('jump', () => s.has('top'));
    expect(s.player.x).toBe(200);
    expect(s.stuck).toBe(false);
  });
  it('fits through a gap of one tile from anywhere below it', () => {
    for (let x = 200 - 4; x <= 206 + 4; x += 0.5) {
      expect(heightOf(onFloor(x, ceiling(140), ceiling(216)), () => 'jump'), `from ${x}`).toBeGreaterThan(50);
    }
  });
});

describe('the details that make it feel right', () => {
  it('turns from a full run within a tenth of a second, a little softer in the air', () => {
    const turn = (s: Scene, held: string) => s.until(held, () => s.player.vx < 0);
    const ground = turn(onFloor().step('right run', 20), 'left run');
    const air = turn(onFloor().step('right run', 20).step('right run jump', 12), 'left run jump');
    expect(ground).toBeLessThanOrEqual(6);
    expect(ground, 'but not in a single tick').toBeGreaterThan(2);
    expect(air).toBeGreaterThan(ground);
    expect(air).toBeLessThanOrEqual(8);
  });
  it('jumps in the very tick of landing when the press came early', () => {
    for (let from = 20; from < 60; from += 1.7) {
      const s = new Scene([floor()], 200, FLOOR - from), ticks = s.until('', () => s.player.grounded);
      const early = new Scene([floor()], 200, FLOOR - from).step('', ticks - 3).step('jump', 3);
      expect(early.events.map(e => e.type)).toEqual(['land', 'jump']);
      expect(early.has('bottom', 0), 'crumbling platforms still notice').toBe(true);
      expect(early.player.vy).toBe(-T.jump);
    }
  });
  it('leaps a little in the direction held, but never adds up', () => {
    expect(onFloor().step('right jump').player.vx).toBeGreaterThanOrEqual(T.jumpPush);
    const s = onFloor(20);
    let most = 0;
    for (let i = 0; i < 180; i++) { s.step(i % 46 < 30 ? 'right run jump' : 'right run'); most = Math.max(most, s.player.vx); }
    expect(most).toBeLessThanOrEqual(T.run + T.jumpPush);
  });
  it('lets extra speed fade slowly while the direction is held', () => {
    const s = onFloor(20);
    s.player.vx = 300;
    expect(s.step('right run', 6).player.vx).toBeGreaterThan(240);
    expect(s.step('right run', 20).player.vx).toBe(T.run);
  });
  it('gives a platform\'s speed to a jump also just after it has stopped, but not later', () => {
    const jumpAfter = (wait: number) => {
      const s = riding([moving(t => ({ x: 100 + 90 * Math.min(t, 0.5), y: 200 - 90 * Math.min(t, 0.5), w: 60, h: 8 }))], 120).step('', 30 + wait);
      expect(s.player.grounded).toBe(true);
      s.step('jump');
      return s.player;
    };
    for (const p of [jumpAfter(-5), jumpAfter(3)]) {
      expect(p.vx).toBeCloseTo(90, 6);
      expect(p.vy).toBeLessThan(-T.jump - 70);
    }
    expect(jumpAfter(12).vx).toBe(0);
    expect(jumpAfter(12).vy).toBeGreaterThan(-T.jump);
  });
  it('gives speed back after brushing a wall that ends', () => {
    // rising past the edge of a block, pressing towards it the whole time
    const s = onFloor(236, still(260, FLOOR - 40, 100, 40)).step('right run', 4);
    s.until('right run jump', () => s.player.vx === 0, 20);
    s.until('right run jump', () => s.player.x + W > 262, 40);
    expect(s.feet).toBeLessThanOrEqual(FLOOR - 40);
    const low = new Scene([floor(), still(260, FLOOR - 40, 100, 40)], 246, FLOOR - 34, { vx: T.run, vy: -200 });
    low.until('right run', () => low.feet < FLOOR - 40);
    expect(low.step('right run').player.vx).toBe(T.run);
  });
});

// ── Walls ─────────────────────────────────────────────────────────────────

/** A tall wall whose left side is at x = 300. */
const WALL = 300;
const wall = (extra: Extra = {}) => still(WALL, -2000, 40, 4000, extra);
/** In the air beside it, `gap` px away. */
const beside = (gap = 0, over: Partial<PlayerState> = {}, ...things: Thing[]) =>
  new Scene(things.length ? things : [wall()], WALL - W - gap, 100, over);

describe('sliding down a wall', () => {
  it('is slow while pressing towards it, faster with down, and over when letting go', () => {
    const s = beside(0, { vy: 200 }).step('right', 20);
    expect(s.player.vy).toBeCloseTo(T.wallSlide, 6);
    expect([s.player.wall, s.player.sliding, s.player.grounded]).toEqual([1, true, false]);
    s.step('right down', 20);
    expect(s.player.vy).toBeCloseTo(T.wallSlideFast, 6);
    expect(s.player.sliding).toBe(true);
    s.step('', 1);
    expect(s.player.sliding).toBe(false);
    s.step('', 10);
    expect(s.player.vy).toBeGreaterThan(T.wallSlideFast + 100);
  });
  it('works on both sides, but only while falling', () => {
    const s = new Scene([still(100, -2000, 40, 4000)], 140, 100, { vy: -100 }).step('left', 3);
    expect([s.player.wall, s.player.sliding]).toEqual([-1, false]);
    s.step('left', 20);
    expect([s.player.wall, s.player.sliding]).toEqual([-1, true]);
  });
  it('is fast on ice and slow on sticky walls', () => {
    const speed = (grip: number) => beside(0, {}, wall({ grip })).step('right', 60).player.vy;
    expect(speed(0.1)).toBeGreaterThan(300);
    expect(speed(2)).toBeCloseTo(T.wallSlide / 2, 6);
  });
  it('slows a fast fall within a moment instead of at once', () => {
    const s = beside(0, { vy: T.maxFall });
    expect(s.step('right').player.vy).toBeGreaterThan(250);
    expect(s.until('right', () => s.player.vy <= T.wallSlide)).toBeLessThanOrEqual(8);
  });
  it('does not happen on one-way platforms or at the border of the level', () => {
    expect(beside(0, {}, wall({ kind: 'oneway' })).step('right', 5).player.wall).toBe(0);
    const s = new Scene([], WIDTH - W, 100).step('right', 20);
    expect([s.player.wall, s.player.sliding]).toEqual([0, false]);
    s.step('right jump');
    expect(s.all).toEqual([]);
  });
  it('ends on the ground', () => {
    const s = beside(0, {}, wall(), floor()).step('right', 200);
    expect([s.player.grounded, s.player.wall, s.player.sliding]).toEqual([true, 0, false]);
  });
  it('is steady on a wall that moves, whichever way', () => {
    for (const [vx, vy] of [[60, 0], [-60, 0], [0, 70], [0, -70], [40, -40], [90, 0], [-200, 0]] as const) {
      const s = beside(0, { vx: Math.max(0, vx), vy: 40 }, gliding({ x: WALL, y: -2000, w: 40, h: 4000 }, vx, vy)).step('right', 12);
      for (let i = 0; i < 25; i++) {
        const y = s.player.y;
        s.step('right');
        expect(s.player.sliding, `${vx}, ${vy}`).toBe(true);
        expect(s.player.x + W, `${vx}, ${vy}`).toBeCloseTo(s.colliders()[0]!.x, 6);
        expect((s.player.y - y) / STEP).toBeCloseTo(vy + T.wallSlide, 6);
        expect(s.has('right', 0)).toBe(true);
      }
    }
    // it swings away faster than one can walk, so catching up takes a moment
    const swing = beside(0, { vx: 120, vy: 40 }, moving(t => ({ x: WALL + 40 * Math.sin(t * 3), y: -2000 + 30 * Math.sin(t * 2), w: 40, h: 4000 }))).step('right', 30);
    for (let i = 0; i < 200; i++) {
      swing.step('right');
      expect(swing.player.sliding).toBe(true);
      expect(swing.player.x + W).toBeCloseTo(swing.colliders()[0]!.x, 6);
    }
  });
});

describe('wall jumps', () => {
  it('go up and away, from up to 3 px, without pressing towards the wall', () => {
    for (const gap of [0, 1.5, 3]) for (const held of ['', ' right', ' left']) {
      const s = beside(gap).step('jump' + held);
      expect(s.events[0], `${gap} px, holding${held}`).toMatchObject({ type: 'walljump', wall: 1 });
      expect(s.player.vx).toBeLessThan(-T.wallJumpX + 15);
      expect(s.player.vy).toBeLessThan(-T.wallJumpY + 20);
      expect([s.player.facing, s.player.sliding, s.player.wall]).toEqual([-1, false, 0]);
    }
    expect(beside(4).step('jump', 3).all).toEqual([]);
  });
  it('go further from the wall while running', () => {
    expect(beside().step('left run jump').player.vx).toBeLessThan(beside().step('left jump').player.vx - 20);
  });
  it('work when pressed a little before reaching the wall', () => {
    const s = beside(12, { vx: 150 });
    const ticks = s.until('right run', () => s.player.wall === 1);
    const early = beside(12, { vx: 150 }).step('right run', ticks - 3).step('right run jump', 3);
    expect(early.events.map(e => e.type)).toEqual(['walljump']);
  });
  it('still work a moment after letting go of the wall, but not for long', () => {
    for (const [late, works] of [[1, true], [5, true], [14, false]] as const) {
      const s = beside(0, { vy: 40 }).step('right', 5).step('left', late).step('left jump', 2);
      expect(s.all.includes('walljump'), `${late} ticks later`).toBe(works);
    }
  });
  it('go higher the longer jump is held', () => {
    const height = (ticks: number) => { const s = beside(), y = s.player.y; let top = y; for (let i = 0; i < 40; i++) { s.step(i < ticks ? 'left jump' : 'left'); top = Math.min(top, s.player.y); } return y - top; };
    expect(height(2)).toBeLessThan(height(10) - 5);
    expect(height(10)).toBeLessThan(height(40) - 3);
    expect(height(40)).toBeGreaterThan(wallJumpHeight() - 1);
    expect(height(40)).toBeLessThan(wallJumpHeight() + 1);
  });
  it('get as far as tuning.ts tells the generator', () => {
    for (const rise of [-60, 0, 30]) for (const run of ['', ' run']) {
      const s = new Scene([wall(), still(0, 100 - rise, WALL - W - 20, 6, { kind: 'oneway' })], WALL - W, 100);
      s.until('left jump' + run, () => s.player.grounded);
      expect(Math.abs(WALL - W - s.player.x - wallJumpReach(rise, !!run)!), `${rise}${run}`).toBeLessThan(6);
    }
    expect(wallJumpReach(60, true)).toBeNull();
  });
  it('listen to steering back from the first tick, softly at first and fully soon after', () => {
    const s = beside().step('right jump'), speeds = [s.player.vx];
    for (let i = 0; i < 20; i++) speeds.push(s.step('right jump').player.vx);
    for (let i = 1; i < speeds.length; i++) expect(speeds[i]! > speeds[i - 1]! || speeds[i] === T.walk, `tick ${i}`).toBe(true);
    const gain = speeds.slice(1).map((v, i) => v - speeds[i]!);
    expect(gain[2]).toBeGreaterThan(5);
    expect(gain[9]).toBeGreaterThan(gain[2]! * 2);
    expect(speeds.findIndex(v => v > 0), 'on the way back').toBeLessThanOrEqual(14);
  });
  it('do not repeat by hammering the key beside the wall', () => {
    const s = beside();
    for (let i = 0; i < 12; i++) s.step(i % 2 ? 'left' : 'left jump');
    expect(s.all.filter(e => e === 'walljump')).toHaveLength(1);
  });
  it('are not taken for a jump from the ground that comes a little early', () => {
    const s = new Scene([wall(), floor()], WALL - W, FLOOR - 40);
    const ticks = s.until('', () => s.player.grounded);
    const early = new Scene([wall(), floor()], WALL - W, FLOOR - 40).step('', ticks - 2).step('jump', 2);
    expect(early.all).toEqual(['land', 'jump']);
  });
  it('take the speed of a moving wall along', () => {
    const vx = (speed: number) => beside(0, { vy: 40 }, gliding({ x: WALL, y: -2000, w: 40, h: 4000 }, speed, 0)).step('right', 5).step('left jump').player.vx;
    expect(vx(-80)).toBeLessThan(vx(0) - 70);
    expect(vx(80)).toBeCloseTo(vx(0), 6);
  });
  it('keep the speed of a trampoline beside the wall', () => {
    const top = (bounce: number) => {
      const s = new Scene([wall(), floor({ bounce })], WALL - W, FLOOR - 10);
      s.until('', () => s.all.includes('bounce'));
      s.step('', 3).step('left jump', 1);
      expect(s.all).toContain('walljump');
      let best = Infinity;
      for (let i = 0; i < 60; i++) { s.step('left jump'); best = Math.min(best, s.player.y); }
      return FLOOR - best;
    };
    expect(top(500)).toBeGreaterThan(top(300) + 60);
  });

  it('never cost height, however short the press: a trampoline beside a wall helps', () => {
    const top = (pressAt: number, hold: number) => {
      const s = new Scene([wall(), floor({ bounce: 430 })], WALL - W, FLOOR - 10);
      s.until('', () => s.all.includes('bounce'));
      let best = Infinity;
      for (let i = 0; i < 90; i++) { s.step(i >= pressAt && i < pressAt + hold ? 'left jump' : ''); best = Math.min(best, s.player.y); }
      expect(s.all.includes('walljump')).toBe(hold > 0);
      return FLOOR - best;
    };
    const alone = top(0, 0);
    for (const pressAt of [1, 8, 16, 24]) for (const hold of [1, 4, 30]) {
      expect(top(pressAt, hold), `pressed after ${pressAt} ticks for ${hold}`).toBeGreaterThan(alone - 1);
    }
    expect(top(28, 30), 'pressed near the top').toBeGreaterThan(alone + 1.5 * TILE);
  });

  /** Presses jump `late` ticks after reaching a wall, for `hold` ticks. Returns the height won per jump. */
  const climb = (s: Scene, late: number, hold: number, held: () => string, atWall: () => boolean): number => {
    const heights: number[] = [];
    let since = 0, press = 0;
    for (let i = 0; i < 700 && heights.length < 7; i++) {
      since = atWall() ? since + 1 : 0;
      if (since > late && press < 0) { heights.push(s.player.y); press = hold; }
      s.step(held() + (press-- > 0 ? ' jump' : ''));
    }
    expect(heights).toHaveLength(7);
    return (heights[1]! - heights[6]!) / 5;
  };
  it('climb a single wall by steering back again and again', () => {
    // from perfect timing to a slow finger that lets go early
    for (const [late, hold, from, to] of [[0, 24, 1.7, 2.1], [4, 16, 1.2, 1.8], [6, 14, 0.7, 1.5]] as const) for (const run of ['', ' run']) {
      const s = beside(), won = climb(s, late, hold, () => 'right' + run, () => s.player.wall === 1);
      expect(won / TILE, `${late} ticks late${run}`).toBeGreaterThan(from);
      expect(won / TILE, `${late} ticks late${run}`).toBeLessThan(to);
      if (late === 4) expect(won).toBeGreaterThan(T.wallClimb);
    }
  });
  it('bounce between two walls, higher than on a single one', () => {
    for (const [tiles, run] of [[2, ''], [2, ' run'], [3, ''], [3, ' run'], [4, ' run']] as const) {
      const s = beside(0, {}, wall(), still(WALL - tiles * TILE - 40, -2000, 40, 4000));
      let side = 1;
      const won = climb(s, 2, 12, () => (side > 0 ? 'right' : 'left') + run, () => {
        if (s.events.some(e => e.type === 'walljump')) side = -side;
        return s.player.wall === side;
      });
      expect(won, `${tiles} tiles apart${run}`).toBeGreaterThan(T.wallClimb + 5);
    }
  });
  it('get up a shaft that is one tile wide, with any keys', () => {
    for (const held of ['', 'left', 'right', 'right run']) {
      const s = beside(3, {}, wall(), still(WALL - TILE - 40, -2000, 40, 4000)), y = s.player.y;
      for (let i = 0; i < 120; i++) s.step(held + (i % 16 < 10 ? ' jump' : ''));
      expect(y - s.player.y, `holding "${held}"`).toBeGreaterThan(8 * TILE);
      expect(s.stuck).toBe(false);
    }
  });
  it('get out through a gap of one tile in the ceiling beside the wall', () => {
    const s = new Scene([floor(), still(WALL, FLOOR - 70, 40, 70), still(0, FLOOR - 86, WALL - TILE, 16), still(WALL, FLOOR - 200, 40, 130)], WALL - W - 1, FLOOR).step('', 2);
    for (let i = 0; i < 200 && s.feet > FLOOR - 90; i++) s.step(i % 18 < 12 ? 'right jump' : 'right');
    expect(s.feet).toBeLessThanOrEqual(FLOOR - 90);
    expect(s.player.dead).toBe(false);
  });
});

// ── From wall to wall ─────────────────────────────────────────────────────

/** Two tall walls, `tiles` apart. The left one ends at x = 200. */
const LEFT_WALL = 200;
const shaft = (tiles: number, ...more: Thing[]) =>
  [still(LEFT_WALL - 40, -4000, 40, 6000), still(LEFT_WALL + tiles * TILE, -4000, 40, 6000), ...more];
/** Sliding down the right one, with → held. */
const inShaft = (tiles: number, ...more: Thing[]) =>
  new Scene(shaft(tiles, ...more), LEFT_WALL + tiles * TILE - W, 100, { vy: 40 }).step('right', 4);
const atWall = (s: Scene, tiles: number) => s.player.x < LEFT_WALL + 0.1 ? -1 : s.player.x > LEFT_WALL + tiles * TILE - W - 0.1 ? 1 : 0;

describe('jumping between two walls', () => {
  /**
   * Climbs with jump, 4 ticks after reaching each wall. `keys` says what is held `ticks` after
   * the last jump, which went from the wall `side`. Returns the tiles won per jump.
   */
  const zigzag = (tiles: number, hold: number, keys: (ticks: number, side: number) => string): number => {
    const s = inShaft(tiles), heights: number[] = [];
    let side = 1, since = 0, ticks = 99;
    for (let i = 0; i < 600 && heights.length < 9; i++) {
      since = atWall(s, tiles) === side ? since + 1 : 0;
      if (since > 4 && ticks > hold) { heights.push(s.player.y); ticks = 0; side = -side; }
      s.step(keys(ticks, -side) + (ticks < hold ? ' jump' : ''));
      ticks++;
    }
    expect(heights, `${tiles} tiles: gets across every time`).toHaveLength(9);
    return (heights[2]! - heights[8]!) / 6 / TILE;
  };
  const towards = (side: number) => (side > 0 ? 'right' : 'left');

  it('needs nothing but jump, up to 6 tiles apart, walking or running', () => {
    for (const tiles of [1.5, 2, 3, 4, 5, 6]) for (const run of ['', ' run']) {
      const won = zigzag(tiles, 14, () => run);
      expect(won, `${tiles} tiles${run}`).toBeGreaterThan(1.3);
      expect(won, `${tiles} tiles${run}`).toBeLessThan(2.2);
    }
  });
  it('works whenever the direction key changes, early or late', () => {
    for (const tiles of [2, 3, 4, 5]) for (const late of [0, 3, 6, 9, 12]) {
      const won = zigzag(tiles, 14, (ticks, side) => towards(ticks < late ? side : -side));
      expect(won, `${tiles} tiles, ${late} ticks late`).toBeGreaterThan(1.3);
    }
  });
  it('works with quick taps', () => {
    for (const tiles of [2, 3, 4]) expect(zigzag(tiles, 4, () => ''), `${tiles} tiles`).toBeGreaterThan(0.9);
  });
  it('takes about the same time across any width, and arrives near the top of the arc', () => {
    for (const tiles of [2, 3, 4, 5, 6]) {
      const s = inShaft(tiles).step('jump'), ticks = 1 + s.until('jump', () => atWall(s, tiles) === -1);
      expect(ticks, `${tiles} tiles`).toBeGreaterThanOrEqual(12);
      expect(ticks, `${tiles} tiles`).toBeLessThanOrEqual(24);
      expect(Math.abs(s.player.vy), `${tiles} tiles`).toBeLessThan(120);
    }
  });
  it('remembers a jump pressed while still on the way', () => {
    const s = inShaft(4).step('jump', 5).step('', 4).step('jump', 16); // 0.15 s too early
    expect(s.all.filter(e => e === 'walljump')).toHaveLength(2);
  });
  it('understands turning back just before the wall, together with jump', () => {
    const s = inShaft(4).step('left jump', 14), left = () => s.player.x - LEFT_WALL;
    s.until('left', () => left() < 12);
    s.step('right', 2).step('right jump', 14);
    expect(s.all.filter(e => e === 'walljump')).toHaveLength(2);
    expect(s.player.x).toBeGreaterThan(LEFT_WALL + 20);
  });
  it('still turns round at once when a key is pressed anew on the way', () => {
    const s = inShaft(5).step('jump', 8), vx = s.player.vx;
    s.step('right jump', 2);
    expect(s.player.vx).toBeGreaterThan(vx + 40);
    s.until('right', () => atWall(s, 5) === 1);
  });
  it('leaves climbing one of the two walls alone', () => {
    const one = new Scene([still(LEFT_WALL + 48, -4000, 40, 6000)], LEFT_WALL + 48 - W, 100, { vy: 40 }).step('right', 4), two = inShaft(3);
    for (let i = 0; i < 240; i++) {
      const held = `right${i % 30 < 14 ? ' jump' : ''}`;
      one.step(held); two.step(held);
      expect([two.player.x, two.player.y], `tick ${i}`).toEqual([one.player.x, one.player.y]);
    }
    expect(two.player.y).toBeLessThan(50);
  });
  it('lets the other wall catch the player without any key', () => {
    const s = inShaft(3).step('jump', 10);
    s.until('', () => s.player.sliding);
    s.step('', 60);
    expect([s.player.sliding, s.player.wall]).toEqual([true, -1]);
    expect(s.player.vy).toBeCloseTo(T.wallSlide, 6);
  });
  it('lets go of that wall soon when the old key still pulls away, and at once for a new press', () => {
    /** Leaps to the left wall with → held all the way, after coming from there. */
    const arrive = () => {
      const s = inShaft(3).step('jump', 10); // to the left wall
      s.until('', () => s.player.sliding);
      s.step('left jump', 10);               // and back, with ← still held
      s.until('left', () => atWall(s, 3) === 1);
      return s;
    };
    const s = arrive(), ticks = s.until('left', () => atWall(s, 3) !== 1);
    expect(ticks * STEP).toBeGreaterThan(T.cling - 0.02);
    expect(ticks * STEP).toBeLessThan(T.cling + 0.05);
    const fresh = arrive().step('').step('left', 2);
    expect(atWall(fresh, 3)).toBe(0);
  });
  it('is an ordinary wall jump when there is nothing to hold on to on the other side', () => {
    const plain = beside(0, { vy: 40 }).step('right', 4).step('jump').player.vx;
    const from = (...things: Thing[]) => beside(0, { vy: 40 }, wall(), ...things).step('right', 4).step('jump').player.vx;
    expect(from(still(WALL - 64 - 16, 60, 16, 16)), 'a single block').toBe(plain);
    expect(from(still(WALL - 64 - 6, -2000, 6, 4000, { kind: 'oneway' })), 'one-way platforms').toBe(plain);
    expect(from(still(WALL - 8 * TILE - 40, -2000, 40, 4000)), 'too far').toBe(plain);
    expect(from(still(WALL - 5 * TILE - 40, -2000, 40, 4000)), 'a real wall').not.toBe(plain);
  });
  it('does not carry anybody into something deadly', () => {
    const spikes = still(LEFT_WALL, 40, 8, 48, { kind: 'hazard' });
    expect(inShaft(5).step('jump').player.leap).toBeLessThan(0);
    expect(inShaft(5, spikes).step('jump').player.leap).toBe(0);
  });
  it('reaches a wall that moves', () => {
    for (const vx of [-50, 50]) {
      const s = new Scene([wall(), gliding({ x: WALL - 80 - 40, y: -2000, w: 40, h: 4000 }, vx, 0)], WALL - W, 100, { vy: 40 }).step('right', 4).step('jump', 10);
      expect(s.until('', () => s.player.wall === -1 && s.player.sliding, 60), `${vx}`).toBeLessThan(40);
    }
  });
});

describe('holding jump on a wall', () => {
  /** Reaches the wall falling, with these keys. */
  const slide = (keys: string, then = keys) => { const s = beside(6, { vy: 60, jumpHeld: true }).step(`right ${keys}`, 25); s.step(`right ${then}`, 10); return s; };
  it('slows the slide down while the key from the last jump stays down', () => {
    expect(slide('').player.vy).toBeCloseTo(T.wallSlide, 6);
    expect(slide('jump').player.vy).toBeCloseTo(T.wallSlideHeld, 6);
    expect(T.wallSlideHeld).toBeLessThan(T.wallSlide / 3);
    expect(slide('jump').all, 'no jump').toEqual([]);
  });
  it('slides on normally after letting go, and the next press jumps', () => {
    const s = slide('jump', '');
    expect(s.player.vy).toBeCloseTo(T.wallSlide, 6);
    expect(s.step('right jump').events[0]).toMatchObject({ type: 'walljump' });
  });
  it('still goes down fast with down', () => {
    expect(slide('jump down').player.vy).toBeCloseTo(T.wallSlideFast, 6);
  });
  it('works on the wall a leap ends at', () => {
    const s = inShaft(3).step('jump', 60);
    expect([s.player.sliding, s.player.wall]).toEqual([true, -1]);
    expect(s.player.vy).toBeCloseTo(T.wallSlideHeld, 6);
  });
});

// ── One-way platforms ─────────────────────────────────────────────────────

describe('one-way platforms', () => {
  const plank = (feet: number, extra: Extra = {}) => still(150, feet, 120, 6, { kind: 'oneway', ...extra });
  it('can be jumped through from below and stood on', () => {
    const s = onFloor(200, plank(FLOOR - 44));
    s.until('jump', () => s.player.grounded);
    expect(s.feet).toBeCloseTo(FLOOR - 44, 6);
    expect(s.player.groundPart).toBe(1);
  });
  it('can be left downwards, and one press drops only through one', () => {
    const s = new Scene([floor(), plank(100), plank(130)], 200, 100).step('', 2).step('down', 1);
    expect(s.player.grounded).toBe(false);
    s.until('', () => s.player.grounded);
    expect(s.feet).toBeCloseTo(130, 6);
    s.until('down', () => s.player.grounded);
    expect(s.feet, 'down does nothing on solid ground').toBeCloseTo(FLOOR, 6);
    s.step('down', 10);
    expect(s.player.grounded).toBe(true);
  });
  it('do not stop anybody from the side', () => {
    const s = onFloor(100, still(150, FLOOR - 8, 60, 6, { kind: 'oneway' })).step('right run', 60);
    expect(s.player.x).toBeGreaterThan(210);
    expect(s.feet).toBe(FLOOR);
  });
  it('lift a player when they rise, also through the floor', () => {
    const s = onFloor(200, gliding({ x: 150, y: FLOOR + 30, w: 120, h: 6 }, 0, -60, { kind: 'oneway' })).step('', 60);
    expect(s.feet).toBeCloseTo(FLOOR + 30 - 60 * s.t, 6);
    expect(s.player.grounded).toBe(true);
  });
  it('can be dropped through while they rise or sink', () => {
    for (const vy of [-90, 90]) {
      const s = riding([gliding({ x: 150, y: 150, w: 120, h: 6 }, 0, vy, { kind: 'oneway' })], 200).step('', 5);
      expect(s.player.grounded).toBe(true);
      s.step('down').step('', 12);
      expect(s.player.grounded).toBe(false);
      expect(s.feet).toBeGreaterThan(s.colliders()[0]!.y + 5);
    }
  });
  it('pass through a player who is held down by a ceiling', () => {
    const s = new Scene([gliding({ x: 150, y: 150, w: 120, h: 6 }, 0, -60, { kind: 'oneway' }), still(100, 100, 200, 16)], 200, 150).step('', 90);
    expect(s.player.dead).toBe(false);
    expect(s.feet).toBeGreaterThan(150);
  });
});

// ── Riding ────────────────────────────────────────────────────────────────

describe('riding', () => {
  const directions: [string, number, number][] = [
    ['right', 90, 0], ['left', -90, 0], ['up', 0, -90], ['down', 0, 90], ['down fast', 0, 300],
    ['up fast', 0, -300], ['diagonally', 70, 70], ['sideways fast', 300, 0],
  ];
  for (const [name, vx, vy] of directions) for (const kind of ['solid', 'oneway'] as const) it(`${name} on a ${kind} platform, without slipping or losing contact`, () => {
    const s = riding([gliding({ x: 200, y: 1000, w: 48, h: 6 }, vx, vy, { kind })], 215), offset = 15;
    for (let i = 0; i < 40; i++) {
      s.step();
      const c = s.colliders()[0]!;
      expect(s.player.grounded).toBe(true);
      expect(s.has('bottom', 0)).toBe(true);
      expect(s.feet).toBeCloseTo(c.y, 9);
      expect(s.player.x - c.x).toBeCloseTo(offset, 6);
      expect([s.player.vx, s.player.vy]).toEqual([0, 0]);
    }
    expect(s.all).toEqual([]);
  });
  it('back and forth and up and down for a long time', () => {
    const s = riding([moving(t => ({ x: 200 + 80 * Math.sin(t * 2), y: 150 + 60 * Math.sin(t * 3), w: 48, h: 6 }))], 219);
    for (let i = 0; i < 3000; i++) { s.step(); expect(s.feet).toBeCloseTo(s.colliders()[0]!.y, 9); }
    expect(s.player.x - s.colliders()[0]!.x).toBeCloseTo(19, 6);
    expect(s.all).toEqual([]);
  });
  it('lets the player walk on it at the usual speed', () => {
    const s = riding([gliding({ x: 50, y: 150, w: 300, h: 8 }, -40, 20)], 200).step('right', 12);
    const on = () => s.player.x - s.colliders()[0]!.x, from = on();
    s.step('right', 30);
    expect(on() - from).toBeCloseTo(T.walk * 30 * STEP, 6);
  });
  it('a jump keeps the platform\'s speed and comes down on the same spot', () => {
    const s = riding([gliding({ x: 100, y: 200, w: 48, h: 8 }, 80, 0)], 119).step('', 2), offset = 19;
    s.step('jump');
    expect(s.player.vx).toBeCloseTo(80, 6);
    s.until('jump', () => s.player.grounded);
    expect(s.player.x - s.colliders()[0]!.x).toBeCloseTo(offset, 6);
  });
  it('a jump off a platform goes further in its direction', () => {
    const reach = (speed: number) => {
      const s = riding([gliding({ x: 50, y: 200, w: 100, h: 8 }, speed, 0), still(0, 260, WIDTH, 20)], 80).step('right run', 12);
      const x = s.player.x;
      s.until('right run jump', () => !s.player.grounded);
      s.until('right run jump', () => s.player.grounded);
      return s.player.x - x;
    };
    expect(reach(60) - reach(0)).toBeGreaterThan(35);
  });
  it('a jump from a rising platform goes higher, one from a sinking platform is not weaker', () => {
    const top = (vy: number) => {
      const s = riding([gliding({ x: 100, y: 200, w: 48, h: 8 }, 0, vy)], 119).step('', 2), y = s.player.y;
      let best = y;
      for (let i = 0; i < 40; i++) { s.step('jump'); best = Math.min(best, s.player.y); }
      return y - best;
    };
    expect(top(-60)).toBeGreaterThan(top(0) + 15);
    expect(top(60)).toBeGreaterThan(top(0) - 2);
  });
  it('running off keeps the platform\'s speed too', () => {
    const s = riding([gliding({ x: 100, y: 100, w: 48, h: 8 }, 60, 0)], 119);
    s.until('right run', () => !s.player.grounded);
    expect(s.player.vx).toBeGreaterThan(T.run + 55);
  });
  it('a wall or a floor stops the ride without hurting', () => {
    const s = riding([gliding({ x: 100, y: 100, w: 48, h: 8 }, 60, 0), still(170, 60, 20, 39)], 119).step('', 60);
    expect(s.player.dead).toBe(false);
    expect(s.player.x).toBeCloseTo(170 - W, 6);
    expect(s.player.vx).toBe(0);
    const down = riding([gliding({ x: 100, y: 100, w: 48, h: 8 }, 0, 60), still(130, 130, 100, 20)], 125).step('', 60);
    expect(down.feet).toBeCloseTo(130, 6);
    expect(down.player.groundPart).toBe(1);
  });
  it('ends when the platform vanishes', () => {
    const s = new Scene([still(150, 100, 100, 8), floor()], 200, 100).step('', 3);
    s.things[0] = still(-999, 100, 1, 1);
    s.step();
    expect(s.player.grounded).toBe(false);
    s.step('jump');
    expect(s.all).toContain('jump'); // coyote time counts here as well
  });
});

/** What the platforms session builds: a bar at any angle, out of upright boxes. */
const bar = (cx: number, cy: number, length: number, size: number, angle: (t: number) => number, piece = 7): Thing[] => {
  const count = Math.ceil(length / size), gap = (length - size) / (count - 1);
  return Array.from({ length: count }, (_, i) => moving(t => {
    const out = i * gap - (length - size) / 2, a = angle(t);
    return { x: cx + out * Math.cos(a) - size / 2, y: cy + out * Math.sin(a) - size / 2, w: size, h: size };
  }, { piece }));
};

describe('platforms made of several boxes', () => {
  it('a tilted bar can be walked up and down without losing speed or the ground', () => {
    for (const degrees of [-30, -20, -10, 10, 20, 30]) for (const size of [6, 8]) {
      const boxes = bar(250, 150, 160, size, () => (degrees * Math.PI) / 180);
      const s = new Scene(boxes, 190, 60);
      s.until('', () => s.player.grounded);
      s.step('right', 12);
      let ticks = 0;
      while (s.player.x < 300) {
        const x = s.player.x;
        s.step('right');
        ticks++;
        expect(Math.abs(s.player.x - x - T.walk * STEP), `${degrees}° out of ${size} px boxes`).toBeLessThan(0.02);
        expect(s.player.grounded).toBe(true);
        expect(s.stuck).toBe(false);
      }
      expect(ticks).toBeGreaterThan(40);
      expect(s.all.filter(e => e === 'land')).toHaveLength(1);
    }
  });
  it('a swinging bar carries a player who stands on it', () => {
    for (const off of [-40, -15, 0, 15, 40]) {
      const s = new Scene(bar(250, 150, 112, 8, t => 0.45 * Math.sin(t * 1.5)), 245 + off, 146).step('', 5);
      let lost = 0, jolt = 0;
      for (let i = 0; i < 600; i++) {
        const y = s.player.y;
        s.step();
        if (!s.player.grounded) lost++;
        jolt = Math.max(jolt, Math.abs(s.player.y - y));
        expect(s.stuck).toBe(false);
      }
      expect(s.player.dead).toBe(false);
      expect(lost, `standing ${off} px from the middle`).toBe(0);
      expect(jolt).toBeLessThan(3);
    }
  });
  it('a turning bar never swallows, crushes or launches anybody', () => {
    for (const speed of [-2.5, -1, 1, 2.5]) for (let off = -45; off <= 45; off += 15) {
      const s = new Scene(bar(250, 150, 112, 8, t => t * speed), 245 + off, 146);
      for (let i = 0; i < 400; i++) {
        s.step(i % 90 < 45 ? 'right' : 'left');
        expect(s.stuck).toBe(false);
        expect(s.player.dead).toBe(false);
        expect(s.player.vy).toBeGreaterThan(-160);
      }
    }
  });
});

// ── Pushing and crushing ──────────────────────────────────────────────────

describe('being pushed', () => {
  it('by a wall, at its speed, without getting inside', () => {
    for (const speed of [30, 120, 300]) for (const wide of [4, 30]) for (const side of [1, -1]) {
      const s = onFloor(250, gliding({ x: 250 + (side > 0 ? -wide - 12 : W + 12), y: FLOOR - 20, w: wide, h: 20 }, speed * side, 0));
      let pushed = 0;
      for (let i = 0; i < 60 && s.player.x > 10 && s.player.x < WIDTH - 20; i++) {
        s.step();
        expect(s.stuck).toBe(false);
        if (s.has(side > 0 ? 'left' : 'right', 1)) pushed++;
      }
      expect(pushed, `${wide} px thick at ${speed * side} px/s`).toBeGreaterThan(5);
      expect(s.player.dead).toBe(false);
      expect(Math.sign(s.player.x - 250)).toBe(side);
    }
  });
  it('over a small lip', () => {
    const s = onFloor(250, gliding({ x: 210, y: FLOOR - 20, w: 20, h: 17 }, 60, 0), still(280, FLOOR - 3, 60, 10)).step('', 80);
    expect(s.player.dead).toBe(false);
    expect(s.player.x).toBeGreaterThan(280);
  });
  it('upwards by a fast lift coming out of the floor', () => {
    const s = onFloor(250, gliding({ x: 230, y: FLOOR + 40, w: 48, h: 4 }, 0, -300)).step('', 20);
    expect(s.feet).toBeCloseTo(s.colliders()[1]!.y, 6);
    expect(s.has('bottom', 1)).toBe(true);
  });
  it('downwards in the air by a ceiling coming down', () => {
    const s = new Scene([gliding({ x: 200, y: 60, w: 60, h: 4 }, 0, 300)], 225, 100, { vy: -200 });
    let hit = false;
    for (let i = 0; i < 20; i++) { s.step(); hit ||= s.has('top', 0); expect(s.stuck).toBe(false); }
    expect(hit).toBe(true);
    expect(s.player.vy).toBeGreaterThan(0);
  });
});

describe('being crushed', () => {
  const crushed = (s: Scene, ticks = 200) => {
    s.step('', ticks);
    expect(s.player.dead).toBe(true);
    expect(s.events.filter(e => e.type === 'die')).toEqual([{ type: 'die', cause: 'crush', x: s.player.x, y: s.player.y }]);
  };
  it('between a press and the floor, however fast or thin', () => {
    for (const speed of [20, 60, 300]) for (const thick of [4, 40]) crushed(onFloor(250, gliding({ x: 230, y: 100, w: 48, h: thick }, 0, speed)), 400);
  });
  it('between a lift and the ceiling', () => crushed(new Scene([gliding({ x: 200, y: 150, w: 48, h: 8 }, 0, -40), still(100, 80, 300, 16)], 220, 150)));
  it('between a sliding wall and a fixed one', () => crushed(onFloor(250, gliding({ x: 200, y: 150, w: 16, h: 50 }, 40, 0), still(300, 150, 16, 50))));
  it('between two walls that close', () => crushed(onFloor(250, gliding({ x: 200, y: 150, w: 16, h: 50 }, 40, 0), gliding({ x: 300, y: 150, w: 16, h: 50 }, -40, 0))));
  it('against the border of the level', () => crushed(onFloor(20, gliding({ x: 60, y: 150, w: 16, h: 50 }, -60, 0))));
  it('but not when only a corner is caught: then the player slips out', () => {
    for (const x of [260 - 3, 200 - W + 3]) {
      const s = onFloor(x, moving(t => ({ x: 200, y: Math.min(FLOOR - 1, 120 + 60 * t), w: 60, h: 4 }))).step('', 120);
      expect(s.player.dead).toBe(false);
      expect(s.stuck).toBe(false);
    }
  });
  it('but not in a gap that is just wide enough', () => {
    const s = onFloor(250, moving(t => ({ x: 200 + Math.min(34, 40 * t), y: 150, w: 16, h: 50 })), still(260, 150, 16, 50)).step('', 200);
    expect(s.player.dead).toBe(false);
    const low = onFloor(250, moving(t => ({ x: 200, y: Math.min(FLOOR - H - 20, 100 + 40 * t), w: 100, h: 20 }))).step('', 200);
    expect(low.player.dead).toBe(false);
  });
  it('makes room when something solid appears on top of the player', () => {
    const s = onFloor(250);
    s.things.push(still(246, FLOOR - 16, 16, 16));
    s.step();
    expect(s.player.dead).toBe(false);
    expect(s.stuck).toBe(false);
  });
});

// ── Fast and thin ─────────────────────────────────────────────────────────

describe('nothing is too fast', () => {
  it('to land on something 4 px thin, at any height', () => {
    for (const kind of ['solid', 'oneway'] as const) for (let y = 0; y < 12; y += 0.37) {
      for (const vy of [0, -300, 300]) {
        const s = new Scene([gliding({ x: 0, y: 400, w: 400, h: 4 }, 0, vy, { kind })], 200, 250 + y, { vy: T.maxFall });
        s.until('', () => s.player.grounded, 200);
        expect(s.feet).toBeCloseTo(s.colliders()[0]!.y, 6);
      }
    }
  });
  it('to be stopped by a wall 4 px thin', () => {
    for (let x = 0; x < 6; x += 0.31) for (const vx of [0, -300]) {
      const s = onFloor(100 + x, gliding({ x: 300, y: FLOOR - 30, w: 4, h: 30 }, vx, 0));
      s.player.vx = 900;
      for (let i = 0; i < 30; i++) { s.step('right run'); expect(s.player.x + W).toBeLessThanOrEqual(s.colliders()[1]!.x + 0.02); }
    }
  });
});

// ── Forces and springs ────────────────────────────────────────────────────

describe('forces', () => {
  it('push in the air and fade out at a speed that fits their strength', () => {
    const s = new Scene([], 50, 100);
    s.force = { x: 400, y: -T.gravity };
    s.step('', 10);
    expect(s.player.vx).toBeCloseTo(400 * 10 * STEP, 6);
    s.step('', 60);
    expect(s.player.vx).toBeCloseTo(400 * T.windTime, 0);
  });
  it('lift the player off the ground when stronger than gravity', () => {
    const s = onFloor();
    s.force = { x: 0, y: -T.gravity * 0.9 };
    expect(s.step('', 10).player.grounded).toBe(true);
    s.force = { x: 0, y: -T.gravity * 1.5 };
    expect(s.step('', 20).feet).toBeLessThan(FLOOR - 15);
  });
  it('do not move somebody who stands still when they are weak, but do when they are strong', () => {
    const s = onFloor(), x = s.player.x;
    s.force = { x: 150, y: 0 };
    expect(s.step('', 60).player.x).toBe(x);
    s.force = { x: 3000, y: 0 };
    expect(s.step('', 60).player.x).toBeGreaterThan(x + 40);
  });
  it('can be fought against', () => {
    const s = new Scene([], 300, 100);
    s.force = { x: 500, y: -T.gravity };
    expect(s.step('left run', 60).player.vx).toBeLessThan(-T.walk);
  });
  it('set an exact speed when a gadget asks for it', () => {
    const s = new Scene([], 100, 100, { vx: -80 });
    s.force = { x: (300 - s.player.vx) / STEP, y: 0 };
    expect(s.step().player.vx).toBeCloseTo(300, 6);
  });
});

describe('springs', () => {
  it('always throw equally high, whatever the height, speed and timing of the landing', () => {
    const heights: number[] = [];
    for (let from = 20; from < 120; from += 3.3) {
      const s = new Scene([floor({ bounce: 400 })], 200, FLOOR - from);
      s.until('', () => s.events.some(e => e.type === 'bounce'));
      expect(s.has('bottom', 0)).toBe(true);
      expect(s.feet).toBe(FLOOR);
      heights.push(heightOf(s, () => ''));
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1e-6);
    expect(heights[0]!).toBeCloseTo(400 ** 2 / (2 * T.gravity), 0);
  });
  it('are not cut short by letting go of jump', () => {
    const s = onFloor(200, still(260, FLOOR - 4, 60, 8, { bounce: 400 }));
    s.step('right run jump', 5);
    s.until('right run jump', () => s.events.some(e => e.type === 'bounce'));
    s.step('');
    expect(s.player.vy).toBeLessThan(-350);
  });
  it('win over plain ground at the same height, also when walked onto', () => {
    const s = new Scene([still(0, FLOOR, 200, 20), still(200, FLOOR, 32, 20, { bounce: 300 }), still(232, FLOOR, 200, 20)], 150, FLOOR).step('', 2);
    s.until('right', () => s.events.some(e => e.type === 'bounce'));
    expect(s.player.x + W).toBeLessThan(204);
    expect(s.player.vx, 'keeps running').toBe(T.walk);
  });
});

// ── Contacts ──────────────────────────────────────────────────────────────

describe('contacts', () => {
  it('report everything the player stands on, every tick, once', () => {
    const s = new Scene([still(100, FLOOR, 105, 20), still(205, FLOOR, 100, 20)], 200, FLOOR).step('', 1);
    for (let i = 0; i < 20; i++) {
      s.step();
      expect(s.contacts).toEqual(expect.arrayContaining([{ piece: 0, part: 0, side: 'bottom' }, { piece: 0, part: 1, side: 'bottom' }]));
      expect(s.contacts).toHaveLength(2);
    }
  });
  it('are empty in the air', () => expect(new Scene([floor()], 200, 100).step('', 5).contacts).toEqual([]));
  it('ignore hazards', () => {
    const s = onFloor(200, still(190, FLOOR - 20, 40, 20, { kind: 'hazard' })).step('right', 10);
    expect(s.contacts).toEqual([{ piece: 0, part: 0, side: 'bottom' }]);
  });
  it('announce landing once', () => {
    expect(new Scene([floor()], 200, 150).step('', 60).all).toEqual(['land']);
  });
});

// ── Everything at once ────────────────────────────────────────────────────

describe('in a room full of moving things', () => {
  const NAMES = ['', 'left', 'right', 'left run', 'right run', 'jump', 'right run jump', 'left run jump', 'down', 'left jump'];
  const room = (rng: Rng): Thing[] => {
    const range = (a: number, b: number) => a + (b - a) * rng.next();
    const walls = [still(0, 270, WIDTH, 18), still(0, 0, WIDTH, 16), still(0, 0, 16, 288), still(496, 0, 16, 288)];
    const things = Array.from({ length: 14 }, (_, i): Thing => {
      const x = range(30, 440), y = range(40, 240), w = range(4, 60), h = range(4, 30), piece = i + 1;
      const extra: Extra = { piece, kind: rng.next() < 0.35 ? 'oneway' : 'solid', grip: rng.next() < 0.2 ? 0.1 : 1 };
      if (rng.next() < 0.15) extra.belt = range(-120, 120);
      if (rng.next() < 0.1) extra.bounce = range(200, 500);
      if (rng.next() < 0.4) return still(x, y, w, h, extra);
      const ax = range(0, 60), ay = range(0, 60), speed = range(0.5, 5), phase = range(0, 6);
      return moving(t => ({ x: x + ax * Math.sin(t * speed + phase), y: y + ay * Math.cos(t * speed), w, h }), extra);
    });
    return [...walls, ...things, ...bar(range(100, 400), range(80, 200), 80, 8, t => t * 1.3, 50)];
  };
  it('the player is never inside a solid, never outside the room, and copies behave the same', () => {
    let crushes = 0, ticks = 0;
    const problems: string[] = [];
    for (let seed = 1; seed <= 80; seed++) {
      const rng = new Rng(seed), s = new Scene(room(rng), 20 + 460 * rng.next(), 60 + 180 * rng.next());
      let held = '';
      for (let i = 0; i < 400; i++) {
        const wrong = (what: string) => problems.push(`seed ${seed}, tick ${i}: ${what}`);
        if (rng.next() < 0.08) held = rng.pick(NAMES);
        const twin = new Scene(s.things, 0, 0, s.player), p = s.player;
        twin.t = s.t;
        s.step(held);
        twin.step(held);
        for (const k of Object.keys(p) as (keyof PlayerState)[]) if (twin.player[k] !== p[k]) wrong(`the copy has another ${k}`);
        ticks++;
        if (![p.x, p.y, p.vx, p.vy].every(Number.isFinite)) wrong('not a number');
        if (new Set(s.contacts.map(c => `${c.piece}/${c.part}/${c.side}`)).size !== s.contacts.length) wrong('contact reported twice');
        if (p.dead) {
          crushes++;
          const solids = s.colliders().filter(c => c.kind === 'solid');
          for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
            const there = { x: p.x + dx, y: p.y + dy, w: W, h: H };
            if (!solids.some(c => overlaps(there, c))) wrong(`crushed, but ${dx}, ${dy} was free`);
          }
          break;
        }
        if (p.grounded && !s.has('bottom')) wrong('standing on nothing');
        // touching the ground and leaving it again within one tick is fine
        if (!p.grounded && s.has('bottom') && !s.events.length) wrong('not standing on what it touches');
        if (s.stuck) wrong('inside a solid');
        if (p.grounded && (p.wall || p.sliding)) wrong('holds a wall while standing');
        if (p.sliding && !p.wall) wrong('slides without a wall');
        if (p.x < 15.9 || p.x > 486.1 || p.y < 15.9 || p.y > 256.1) wrong('outside the room');
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
    expect(ticks).toBeGreaterThan(8000);
    expect(crushes).toBeGreaterThan(0);
  }, 30000);
});
