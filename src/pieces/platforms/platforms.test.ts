import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYER_H, PLAYER_W, STEP, TILE } from '../../core/constants';
import { overlaps } from '../../core/geometry';
import type { Collider, InputFrame, Piece, PieceDef, Rot, World } from '../../core/types';
import { MAPS } from '../../maps';
import { makePiece } from '..';
import { cloneWorld, createWorld, stepWorld } from '../../sim/world';
import { PLATFORMS } from '.';

const COL = 12, ROW = 8, TOP = ROW * TILE;
const keys = (over: Partial<InputFrame> = {}): InputFrame =>
  ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });

const place = (type: string, params: Record<string, number> = {}, over: Partial<Piece> = {}): Piece => {
  const piece = { ...makePiece(type, 1, COL, ROW), ...over };
  return { ...piece, params: { ...piece.params, ...params } };
};
/** Nothing but these pieces. The player waits far away until a test puts them somewhere. */
function worldOf(...pieces: Piece[]): World {
  const world = createWorld({
    mapId: MAPS[0]!.id, seed: 1, difficulty: 0, start: { col: 0, row: 1 }, goal: { col: 31, row: 1 },
    pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })),
  });
  world.base = [];
  world.player.dead = true; // the world goes on without them
  return world;
}
function putPlayer(w: World, centre: number, feet: number): void {
  Object.assign(w.player, { x: centre - PLAYER_W / 2, y: feet - PLAYER_H, vx: 0, vy: 0, dead: false, grounded: false, groundPiece: -1 });
}
const run = (w: World, seconds: number, input = keys(), each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) { stepWorld(w, input); each?.(); }
};
const solids = (w: World, i = 0): Collider[] => w.pieces[i]!.def.colliders(w.pieces[i]!);
const feet = (w: World) => w.player.y + PLAYER_H;
const middle = (c: { x: number; w: number }) => c.x + c.w / 2;
/** Put the player on the first thing there is to stand on and let them settle. */
function standOn(w: World, part = 0): void {
  const c = solids(w).find(s => s.part === part)!;
  putPlayer(w, middle(c), c.y - 1);
  for (let i = 0; i < 30 && !w.player.grounded; i++) stepWorld(w, keys());
}

/** Every combination of the ends and the defaults of all params, with the smallest and biggest size. */
function* extremes(def: PieceDef): Generator<Piece> {
  const specs = def.params ?? [];
  for (const size of [def.size, def.minSize!, def.maxSize!]) for (const rot of def.rotations ?? [0 as Rot]) {
    for (let n = 0; n < 3 ** specs.length; n++) {
      const params = Object.fromEntries(specs.map((s, i) => [s.key, [s.default, s.min, s.max][Math.floor(n / 3 ** i) % 3]!]));
      yield { ...makePiece(def.type, 1, COL, ROW), ...size, rot, params };
    }
  }
}

describe('every platform and block', () => {
  for (const def of PLATFORMS) {
    it(`${def.type} is described well enough to place and edit`, () => {
      expect(def.role).toBe('support');
      expect(def.danger).toBeGreaterThanOrEqual(0);
      expect(def.danger).toBeLessThanOrEqual(0.35);
      for (const side of ['cols', 'rows'] as const) {
        expect(def.minSize![side]).toBeLessThanOrEqual(def.size[side]);
        expect(def.maxSize![side]).toBeGreaterThanOrEqual(def.size[side]);
      }
      for (const p of def.params ?? []) {
        expect(p.min, p.key).toBeLessThanOrEqual(p.default);
        expect(p.max, p.key).toBeGreaterThanOrEqual(p.default);
        const steps = (p.default - p.min) / p.step;
        expect(Math.abs(steps - Math.round(steps)), `${p.key}: the default is on a step`).toBeLessThan(1e-6);
      }
    });

    it(`${def.type} tells its true speed and stays in reach, whatever its settings`, () => {
      for (const piece of extremes(def)) {
        const world = worldOf(piece), reach = def.reach(piece), what = JSON.stringify(piece);
        let before = new Map<number, Collider>();
        for (let i = 0; i < 300; i++) {
          stepWorld(world, keys());
          const now = solids(world);
          if (new Set(now.map(c => c.part)).size !== now.length) expect.fail(`parts are not unique: ${what}`);
          for (const c of now) {
            const old = before.get(c.part);
            if (old && (Math.abs((c.x - old.x) / STEP - c.vx) > 0.01 || Math.abs((c.y - old.y) / STEP - c.vy) > 0.01)) {
              expect.fail(`wrong speed at tick ${i}: ${what}`);
            }
            if (c.x < reach.x - 0.01 || c.y < reach.y - 0.01 || c.x + c.w > reach.x + reach.w + 0.01 || c.y + c.h > reach.y + reach.h + 0.01) {
              expect.fail(`out of reach at tick ${i}: ${what}`);
            }
          }
          before = new Map(now.map(c => [c.part, c]));
        }
      }
    });
  }
});

describe('blocks', () => {
  it('a wall stops you and holds you', () => {
    const w = worldOf(place('block.wall'));
    putPlayer(w, COL * TILE - 20, TOP + 40);
    run(w, 0.1, keys({ right: true }));
    expect(w.player.x + PLAYER_W).toBeLessThanOrEqual(COL * TILE);
    standOn(w);
    expect(feet(w)).toBeCloseTo(TOP);
  });
  it('steps rise to the right, or to the left when turned once', () => {
    for (const [rot, high] of [[0, 2], [1, 0]] as const) {
      const w = worldOf(place('block.steps', {}, { rot }));
      const tops = [0, 1, 2].map(i => solids(w).find(c => c.x === (COL + i) * TILE)!.y);
      expect(tops[high]).toBe(TOP);
      expect(tops[2 - high]).toBe(TOP + 2 * TILE);
      expect(tops[1]).toBe(TOP + TILE);
    }
  });
  it('steps can be longer than high, and hang upside down', () => {
    const wide = solids(worldOf(place('block.steps', {}, { cols: 4, rows: 2 })));
    expect(wide.map(c => [c.w, c.h])).toEqual([[32, 16], [32, 32]]);
    const hanging = solids(worldOf(place('block.steps', {}, { rot: 2 })));
    expect(hanging.every(c => c.y === TOP)).toBe(true);
  });
});

describe('the crate', () => {
  /** Lift the player off and let them drop onto it. */
  const land = (w: World) => { putPlayer(w, middle(solids(w)[0]!), TOP - 12); run(w, 0.3); };

  it('breaks after so many landings, with a warning', () => {
    for (const hits of [2, 3]) {
      const w = worldOf(place('block.crate', { hits }));
      for (let i = 1; i < hits; i++) { land(w); run(w, 1.5); expect(solids(w), `${i} of ${hits}`).toHaveLength(1); }
      land(w);
      expect(solids(w)).toHaveLength(1);
      run(w, 0.5);
      expect(solids(w)).toHaveLength(0);
    }
  });
  it('does not mind being walked on', () => {
    const w = worldOf(place('platform.plain', {}, { col: COL - 3 }), place('block.crate', { hits: 1 }));
    putPlayer(w, (COL - 2) * TILE, TOP - 1);
    run(w, 0.1);
    run(w, 0.5, keys({ right: true }), () => { if (w.player.x > COL * TILE) w.player.x = COL * TILE + 2; });
    expect(w.player.x).toBeGreaterThan(COL * TILE);
    run(w, 2);
    expect(solids(w, 1)).toHaveLength(1);
  });
  it('comes back, but never into the player, and stays away when told to', () => {
    const w = worldOf(place('block.crate', { hits: 1, back: 1 }));
    land(w);
    run(w, 0.7);
    expect(solids(w)).toHaveLength(0);
    const hold = () => putPlayer(w, (COL + 0.5) * TILE, TOP + 15);
    hold();
    run(w, 3, keys(), hold);
    expect(solids(w)).toHaveLength(0);
    putPlayer(w, 20, 40);
    run(w, 2 * STEP);
    expect(solids(w)).toHaveLength(1);

    const never = worldOf(place('block.crate', { hits: 1, back: 0 }));
    land(never);
    run(never, 20);
    expect(solids(never)).toHaveLength(0);
  });
});

describe('the crumbling platform', () => {
  it('holds for a moment, is gone, and comes back', () => {
    const w = worldOf(place('platform.crumble', { delay: 0.6, back: 2 }));
    run(w, 5);
    expect(solids(w), 'left alone it stays').toHaveLength(1);
    standOn(w);
    expect(w.player.grounded).toBe(true);
    run(w, 0.4);
    expect(w.player.grounded, 'the warning').toBe(true);
    run(w, 0.3);
    expect(solids(w)).toHaveLength(0);
    expect(w.player.grounded).toBe(false);
    run(w, 1.6);
    expect(solids(w)).toHaveLength(0);
    run(w, 0.5);
    expect(solids(w)).toHaveLength(1);
  });
  it('goes on breaking after you jumped off, but not when hit from below', () => {
    const w = worldOf(place('platform.crumble'));
    standOn(w);
    putPlayer(w, 20, 40);
    run(w, 0.7);
    expect(solids(w)).toHaveLength(0);
    const below = worldOf(place('platform.crumble'));
    putPlayer(below, middle(solids(below)[0]!), TOP + 30);
    below.player.vy = -250;
    run(below, 0.1);
    expect(below.pieces[0]!.state.phase).toBe(0);
  });
});

describe('the falling platform', () => {
  it('waits, drops faster and faster with its rider, and returns home', () => {
    const w = worldOf(place('platform.falling', { delay: 0.5, drop: 6, pull: 20, back: 1 }));
    run(w, 3);
    expect(solids(w)[0]!.y).toBe(TOP);
    standOn(w);
    run(w, 0.4);
    expect(solids(w)[0]!.y, 'the warning').toBe(TOP);
    run(w, 0.25);
    const slow = solids(w)[0]!.vy;
    run(w, 0.25);
    const fast = solids(w)[0]!.vy;
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow + 40);
    run(w, 1);
    expect(solids(w)[0]!.y).toBe(TOP + 6 * TILE);
    expect(w.player.grounded, 'still aboard').toBe(true);
    expect(feet(w)).toBeCloseTo(TOP + 6 * TILE);
    putPlayer(w, 20, 40);
    run(w, 4);
    expect(solids(w)[0]!.y).toBe(TOP);
    expect(w.pieces[0]!.state.phase).toBe(0);
  });
});

describe('riding', () => {
  /** Ride for a while. Returns how far the ride went. The rider must not slip by more than a pixel. */
  function ride(w: World, seconds: number, part = 0): { x: number; y: number } {
    standOn(w, part);
    run(w, 0.3); // landing on something that moves may slide a little
    const on = () => solids(w).find(c => c.part === part)!;
    const offset = w.player.x - on().x, xs: number[] = [], ys: number[] = [];
    run(w, seconds, keys(), () => {
      expect(w.player.grounded).toBe(true);
      expect(Math.abs(feet(w) - on().y)).toBeLessThan(1);
      expect(Math.abs(w.player.x - on().x - offset)).toBeLessThan(1);
      xs.push(w.player.x);
      ys.push(w.player.y);
    });
    return { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys) };
  }
  it('a moving platform carries you sideways, or up and down', () => {
    const side = ride(worldOf(place('platform.moving', { vertical: 0, distance: 5, speed: 5 })), 8);
    expect(side.x).toBeCloseTo(5 * TILE, 0);
    expect(side.y).toBeLessThan(0.1);
    const up = ride(worldOf(place('platform.moving', { vertical: 1, distance: 4, speed: 5 })), 8);
    expect(up.y).toBeCloseTo(4 * TILE, 0);
    expect(up.x).toBeLessThan(0.1);
  });
  it('a moving platform keeps to its speed, and its phase moves it along', () => {
    const w = worldOf(place('platform.moving', { distance: 4, speed: 3 }), place('platform.moving', { distance: 4, speed: 3, phase: 0.5 }));
    expect(solids(w, 1)[0]!.x - solids(w, 0)[0]!.x).toBeCloseTo(4 * TILE);
    let top = 0;
    run(w, 5, keys(), () => { top = Math.max(top, Math.abs(solids(w)[0]!.vx)); });
    expect(top).toBeCloseTo(3 * TILE, 0);
  });
  it('a swing carries you out to both sides and stays under its pivot in between', () => {
    const far = ride(worldOf(place('platform.swing', { angle: 45 })), 7);
    expect(far.x).toBeCloseTo(2 * Math.SQRT1_2 * 60, 0);
    expect(far.y).toBeGreaterThan(10);
    const still = solids(worldOf(place('platform.swing')))[0]!;
    expect([still.x, still.y]).toEqual([COL * TILE, (ROW + 4) * TILE]);
  });
  it('every seat of a wheel carries you all the way round and stays level', () => {
    for (const count of [2, 3, 4]) for (let part = 0; part < count; part++) {
      const w = worldOf(place('platform.wheel', { count, speed: 90 }));
      expect(solids(w)).toHaveLength(count);
      const way = ride(w, 5, part);
      expect(way.x).toBeCloseTo(6 * TILE - 24, 0);
      expect(way.y).toBeCloseTo(5 * TILE - 6, 0);
    }
  });
  it('a wheel can turn both ways', () => {
    const [a, b] = [1, -1].map(turn => { const w = worldOf(place('platform.wheel', { turn })); run(w, 0.5); return solids(w)[0]!; });
    expect(a!.vy).toBeGreaterThan(0);
    expect(b!.vy).toBeLessThan(0);
  });
});

describe('the lift', () => {
  it('waits for you, takes you there, and comes back when you leave', () => {
    const w = worldOf(place('platform.lift', { way: 0, distance: 5, speed: 4, wait: 1 }));
    run(w, 3);
    expect(solids(w)[0]!.y).toBe(TOP);
    standOn(w);
    run(w, 3);
    expect(feet(w)).toBeCloseTo(TOP - 5 * TILE, 0);
    expect(w.player.grounded).toBe(true);
    run(w, 3);
    expect(feet(w), 'waits up there').toBeCloseTo(TOP - 5 * TILE, 0);
    putPlayer(w, 20, 40);
    run(w, 0.8);
    expect(solids(w)[0]!.y).toBeCloseTo(TOP - 5 * TILE, 0);
    run(w, 3);
    expect(solids(w)[0]!.y).toBeCloseTo(TOP, 0);
  });
  it('goes all four ways', () => {
    [[0, -48], [48, 0], [0, 48], [-48, 0]].forEach(([x, y], way) => {
      const w = worldOf(place('platform.lift', { way, distance: 3 }));
      standOn(w);
      run(w, 2);
      expect(solids(w)[0]!.x - COL * TILE).toBeCloseTo(x!, 0);
      expect(solids(w)[0]!.y - TOP).toBeCloseTo(y!, 0);
    });
  });
});

describe('the turning bar', () => {
  const params = { rest: 1, time: 3 };
  it('is a level floor while it rests, before and after half a turn', () => {
    const w = worldOf(place('platform.spinner', params));
    for (const wait of [0.5, 4]) {
      run(w, wait);
      const now = solids(w);
      expect(Math.min(...now.map(c => c.x))).toBeCloseTo(COL * TILE);
      expect(Math.max(...now.map(c => c.x + c.w))).toBeCloseTo((COL + 5) * TILE);
      for (const c of now) { expect(c.y).toBeCloseTo(TOP); expect(c.vy).toBeCloseTo(0); }
    }
  });
  it('holds only on its tip when it is steep', () => {
    const w = worldOf(place('platform.spinner', params));
    run(w, 2.5); // half of the half turn: upright
    const now = solids(w);
    expect(now).toHaveLength(1);
    expect(now[0]!.y).toBeCloseTo(TOP + 3 - 40, 0);
  });
  it('carries a rider on its rising tip over the top', () => {
    const w = worldOf(place('platform.spinner', params)), first = solids(w)[0]!;
    putPlayer(w, first.x + 3, first.y - 1);
    let best = 999;
    run(w, 2.6, keys(), () => { expect(w.player.grounded || w.tick < 3).toBe(true); best = Math.min(best, feet(w)); });
    expect(best).toBeLessThan(TOP - 30);
  });
  it('drops a rider on the sinking side', () => {
    const w = worldOf(place('platform.spinner', params)), last = solids(w).at(-1)!;
    putPlayer(w, last.x + 3, last.y - 1);
    run(w, 3);
    expect(feet(w)).toBeGreaterThan(TOP + 60);
  });
});

describe('the flip door', () => {
  const params = { every: 2.6 };
  it('is a floor, then a wall, then a floor', () => {
    const w = worldOf(place('platform.flip', params));
    const shape = () => solids(w).map(c => [c.kind, c.w, c.h]);
    run(w, 1);
    expect(shape()).toEqual([['solid', 48, 8]]);
    run(w, 1.45);
    expect(shape(), 'turning').toEqual([]);
    run(w, 1);
    expect(shape()).toEqual([['solid', 8, 48]]);
    run(w, 2.6);
    expect(shape()).toEqual([['solid', 48, 8]]);
    expect(solids(w)[0]!.y).toBe(TOP);
  });
  it('opens under your feet and closes in your way', () => {
    const w = worldOf(place('platform.flip', params));
    standOn(w);
    expect(w.player.grounded).toBe(true);
    run(w, 3);
    expect(feet(w)).toBeGreaterThan(TOP + 20);
    putPlayer(w, (COL + 0.2) * TILE, TOP + 10);
    run(w, 0.2, keys({ right: true, run: true }));
    expect(w.player.x + PLAYER_W).toBeLessThanOrEqual((COL + 1.5) * TILE - 4 + 0.01);
  });
  it('never closes on the player', () => {
    const w = worldOf(place('platform.flip', params));
    const hold = () => putPlayer(w, (COL + 1.5) * TILE, TOP + 24);
    hold();
    run(w, 4, keys(), hold);
    expect(solids(w)).toHaveLength(0);
    putPlayer(w, 20, 40);
    run(w, 2 * STEP);
    expect(solids(w)).toHaveLength(1);
  });
});

describe('the blinking platform', () => {
  it('is there and gone in its rhythm', () => {
    const w = worldOf(place('platform.blink', { on: 2, off: 1 }));
    const seen: number[] = [];
    run(w, 9, keys(), () => seen.push(solids(w).length));
    expect(seen.filter(n => n).length * STEP).toBeCloseTo(6, 1);
    expect([seen[60], seen[150], seen[210]]).toEqual([1, 0, 1]);
  });
  it('takes turns with another one half a rhythm away', () => {
    const w = worldOf(place('platform.blink', { on: 1.6, off: 1.4 }), place('platform.blink', { on: 1.6, off: 1.4, phase: 0.5 }));
    run(w, 9, keys(), () => expect(solids(w, 0).length + solids(w, 1).length).toBeGreaterThan(0));
  });
  it('drops whoever stands on it', () => {
    const w = worldOf(place('platform.blink', { on: 1, off: 1 }));
    standOn(w);
    expect(w.player.grounded).toBe(true);
    run(w, 1.2);
    expect(feet(w)).toBeGreaterThan(TOP + 5);
  });
});

describe('the jump-swap platform', () => {
  it('changes with every jump and with nothing else', () => {
    const w = worldOf(
      place('platform.plain', {}, { col: 2, cols: 6 }),
      place('platform.swap', { first: 1 }), place('platform.swap', { first: 0 }, { row: ROW + 3 }),
    );
    const there = () => [solids(w, 1).length, solids(w, 2).length];
    putPlayer(w, 5 * TILE, TOP - 1);
    run(w, 1, keys({ right: true }), () => { if (w.player.x > 6 * TILE) w.player.x = 3 * TILE; });
    expect(there()).toEqual([1, 0]);
    run(w, 0.1);
    run(w, 1, keys({ jump: true }));
    expect(there(), 'one long press is one jump').toEqual([0, 1]);
    run(w, 0.1);
    run(w, 1, keys({ jump: true }));
    expect(there()).toEqual([1, 0]);
  });
  it('also changes with a second jump that starts before the first one is over', () => {
    const w = worldOf(place('platform.swap'));
    putPlayer(w, 60, 200);
    Object.assign(w.player, { jumping: true, vy: -290 });
    run(w, 0.15, keys({ jump: true }));
    expect(solids(w)).toHaveLength(0);
    Object.assign(w.player, { jumping: true, vy: -290 }); // off a wall
    run(w, 0.1, keys({ jump: true }));
    expect(solids(w)).toHaveLength(1);
  });
});

describe('copies', () => {
  it('of a world with every piece run the same as the original', () => {
    const w = worldOf(...PLATFORMS.map((d, i) => place(d.type, {}, { col: (i * 7) % 26, row: 2 + (i % 4) * 4 })));
    putPlayer(w, 40, 20);
    const input = (i: number) => keys({ right: i % 90 < 60, left: i % 90 > 70, jump: i % 40 < 15 });
    for (let i = 0; i < 100; i++) stepWorld(w, input(i));
    const copy = cloneWorld(w);
    for (let i = 0; i < 400; i++) stepWorld(w, input(i));
    for (let i = 0; i < 400; i++) stepWorld(copy, input(i));
    expect(copy.player).toEqual(w.player);
    expect(copy.pieces.map(p => p.state)).toEqual(w.pieces.map(p => p.state));
  });
});

describe('drawing', () => {
  /** A canvas that writes down what is painted, in level pixels. */
  function recorder() {
    const calls: { color: unknown; x: number; y: number; w: number; h: number }[] = [];
    const stack: [number, number][] = [];
    let origin: [number, number] = [0, 0];
    const g = {
      fillStyle: '' as unknown,
      save: () => stack.push(origin), restore: () => { origin = stack.pop()!; },
      translate: (x: number, y: number) => { origin = [origin[0] + x, origin[1] + y]; },
      fillRect: (x: number, y: number, w: number, h: number) =>
        calls.push({ color: g.fillStyle, x: x + origin[0], y: y + origin[1], w, h }),
      beginPath() {}, rect() {}, clip() {}, createPattern: () => 'dither',
    };
    return { calls, g: new Proxy(g, { set: (t, k, v) => {
      if (k !== 'fillStyle') throw new Error(`Drawing must not set ${String(k)}`);
      return Reflect.set(t, k, v);
    } }) as unknown as CanvasRenderingContext2D };
  }
  beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ getContext: () => recorder().g }) }));
  afterEach(() => vi.unstubAllGlobals());

  for (const def of PLATFORMS) it(`${def.type} is on whole pixels, and holds still in calm mode`, () => {
    const world = worldOf(place(def.type)), rt = world.pieces[0]!;
    standOn(world);
    for (let i = 0; i < 400; i++) {
      stepWorld(world, keys());
      if (i % 5) continue;
      const pictures = [1, 1.27].map(time => { const r = recorder(); def.draw(r.g, rt, { time, calm: true }); return r.calls; });
      expect(pictures[0]).toEqual(pictures[1]);
      const lively = recorder();
      def.draw(lively.g, rt, { time: i / 60, calm: false });
      for (const c of [...pictures[0]!, ...lively.calls]) {
        if (![c.x, c.y, c.w, c.h].every(Number.isInteger)) expect.fail(`not on whole pixels: ${JSON.stringify(c)}`);
      }
      // every collider has its gold edge (or the bright one of a warning) on top
      for (const c of solids(world)) expect(pictures[0]!.some(d =>
        ['#fdcb55', '#fbe9d2'].includes(d.color as string) && d.y === Math.round(c.y) && overlaps(d, c)), `gold at ${c.x},${c.y}`).toBe(true);
    }
  });
});
