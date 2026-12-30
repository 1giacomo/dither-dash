import { describe, expect, it } from 'vitest';
import { COLS, PLAYER_H, PLAYER_W, ROWS, STEP, TILE } from '../../core/constants';
import type { InputFrame, Level, Piece, Rot, SimEvent, World } from '../../core/types';
import { MAPS } from '../../maps';
import { TUNING } from '../../motion/tuning';
import { cloneWorld, createWorld, stepWorld } from '../../sim/world';
import { makePiece, occupied, pieceDef } from '..';
import { box } from '../kit';
import { GADGETS } from '.';
import { portalEnds } from './portal';

const keys = (over: Partial<InputFrame> = {}): InputFrame =>
  ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });

/** An empty room with one long floor, so no test depends on how a map looks. */
const FLOOR = 15 * TILE;
function room(pieces: Piece[], at: { x: number; y: number }): World {
  const level: Level = { mapId: MAPS[0]!.id, seed: 1, difficulty: 0, start: { col: 0, row: 14 }, goal: { col: 31, row: 1 }, pieces };
  const w = createWorld(level);
  w.base = [box({ x: 0, y: FLOOR, w: COLS * TILE, h: 3 * TILE }, 'solid')];
  w.player.x = at.x; w.player.y = at.y;
  return w;
}
const put = (type: string, col: number, row: number, params: Record<string, number> = {}, over: Partial<Piece> = {}): Piece => {
  const p = makePiece(type, 1, col, row);
  return { ...p, ...over, params: { ...p.params, ...params } };
};
const turned = (type: string, col: number, row: number, rot: Rot, params: Record<string, number> = {}): Piece => {
  const p = put(type, col, row, params, { rot });
  return rot % 2 ? { ...p, cols: p.rows, rows: p.cols } : p;
};
/** Standing on top of a row, in the middle of a column. */
const on = (col: number, row: number) => ({ x: col * TILE + (TILE - PLAYER_W) / 2, y: row * TILE - PLAYER_H });
const onFloor = (col: number) => on(col, 15);

interface Run { xs: number[]; ys: number[]; vxs: number[]; events: SimEvent[] }
function play(w: World, seconds: number, input: InputFrame | ((tick: number, w: World) => InputFrame) = keys()): Run {
  const run: Run = { xs: [w.player.x], ys: [w.player.y], vxs: [w.player.vx], events: [] };
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    run.events.push(...stepWorld(w, typeof input === 'function' ? input(i, w) : input));
    run.xs.push(w.player.x); run.ys.push(w.player.y); run.vxs.push(w.player.vx);
  }
  return run;
}
/** Settle on whatever is below, then jump once with the same keys held. Returns how far and how high. */
function jumpFrom(w: World, held: Partial<InputFrame> = {}) {
  play(w, 0.5);
  const x = w.player.x, y = w.player.y;
  let top = y;
  for (let i = 0; i < 240; i++) {
    stepWorld(w, keys({ ...held, jump: true }));
    top = Math.min(top, w.player.y);
    if (w.player.dead || (i > 2 && w.player.grounded)) break;
  }
  return { far: w.player.x - x, high: y - top };
}

describe('trampoline', () => {
  const height = (power: number) => {
    const w = room([put('gadget.trampoline', 10, 14, { power })], on(10, 12));
    const { ys, events } = play(w, 2);
    expect(events.some(e => e.type === 'bounce')).toBe(true);
    return (14 * TILE - PLAYER_H - Math.min(...ys.slice(ys.indexOf(Math.max(...ys))))) / TILE;
  };
  it('throws the player about as high as its setting says', () => {
    for (const power of [4, 7, 10]) expect(Math.abs(height(power) - power)).toBeLessThan(0.75);
  });
  it('goes higher than a jump', () => expect(height(4) * TILE).toBeGreaterThan(jumpFrom(room([], onFloor(5))).high));
  it('starts swinging when landed on and comes to rest again', () => {
    const w = room([put('gadget.trampoline', 10, 14)], on(10, 12)), rest = w.pieces[0]!.state.t;
    play(w, 1, (_, now) => { if (now.pieces[0]!.state.t === 0) now.player.x = 20; return keys(); });
    expect(w.pieces[0]!.state.t).toBeLessThan(1);
    play(w, 2);
    expect(w.pieces[0]!.state.t).toBe(rest);
  });
});

describe('conveyor belt', () => {
  const ride = (dir: number, speed: number, held: Partial<InputFrame> = {}) => {
    const w = room([put('gadget.conveyor', 8, 14, { dir, speed }, { cols: 16 })], on(16, 14));
    play(w, 0.2);
    const x = w.player.x;
    play(w, 1, keys(held));
    return w.player.x - x;
  };
  it('carries a standing player its way, at its speed', () => {
    expect(ride(1, 60)).toBeCloseTo(60, 0);
    expect(ride(-1, 100)).toBeCloseTo(-100, 0);
  });
  it('can be walked against when slow, and only run against when fast', () => {
    expect(ride(-1, 60, { right: true })).toBeGreaterThan(10);
    expect(ride(-1, 130, { right: true })).toBeLessThan(0);
    expect(ride(-1, 130, { right: true, run: true })).toBeGreaterThan(5);
  });
});

describe('ice', () => {
  /** Run up to speed, let go, and see how far it slides. */
  const slide = (pieces: Piece[]) => {
    const w = room(pieces, on(3, 14));
    play(w, 0.2);
    w.player.vx = TUNING.walk;
    const x = w.player.x;
    play(w, 2);
    return w.player.x - x;
  };
  it('lets the player slide on, less so with more grip', () => {
    const floor = put('platform.plain', 2, 14, {}, { cols: 24 });
    const slick = slide([put('gadget.ice', 2, 14, { grip: 0.1 }, { cols: 24 })]);
    const rough = slide([put('gadget.ice', 2, 14, { grip: 0.4 }, { cols: 24 })]);
    expect(slick).toBeGreaterThan(rough);
    expect(rough).toBeGreaterThan(slide([floor]));
    expect(slick).toBeGreaterThan(TILE);
  });
  it('is slow to get going', () => {
    const start = (type: string) => { const w = room([put(type, 2, 14, {}, { cols: 24 })], on(3, 14)); play(w, 0.2); play(w, 0.3, keys({ right: true })); return w.player.vx; };
    expect(start('gadget.ice')).toBeLessThan(start('platform.plain') * 0.6);
  });
});

describe('honey', () => {
  const honey = (glue: number) => room([put('gadget.sticky', 2, 14, { glue }, { cols: 24 })], on(5, 14));
  const speed = (w: World) => { play(w, 0.2); play(w, 1, keys({ right: true })); return w.player.vx; };
  it('slows walking down, more so the stickier it is', () => {
    expect(speed(honey(0.6))).toBeLessThan(TUNING.walk * 0.75);
    expect(speed(honey(1))).toBeLessThan(speed(honey(0.2)));
    expect(speed(honey(1))).toBeGreaterThan(TUNING.walk * 0.2);
  });
  it('makes jumps low, but never impossible', () => {
    const normal = jumpFrom(room([], onFloor(5))).high;
    expect(jumpFrom(honey(0.6)).high).toBeLessThan(normal * 0.8);
    expect(jumpFrom(honey(1)).high).toBeGreaterThan(TILE);
  });
  it('lets go once the player has left it', () => {
    const w = room([put('gadget.sticky', 2, 14, { glue: 1 })], onFloor(10));
    expect(speed(w)).toBeCloseTo(TUNING.walk, 0);
  });
});

describe('booster', () => {
  const flight = (dir: number, params: Record<string, number> = {}, held: Partial<InputFrame> = {}) => {
    const w = room([put('gadget.booster', 15, 14, { dir, ...params })], on(15, 14));
    const x = w.player.x, run = play(w, 1.2, (_, now) => keys(now.player.y < 14 * TILE ? held : {}));
    return { far: Math.max(...run.xs.map(at => (at - x) * dir)), fastest: Math.max(...run.vxs.map(Math.abs)) };
  };
  it('throws the player its way, whatever they were doing', () => {
    expect(flight(1).far).toBeGreaterThan(4 * TILE);
    expect(flight(-1).far).toBeGreaterThan(4 * TILE);
    expect(flight(1, {}, { left: true }).far).toBeGreaterThan(2 * TILE);
  });
  it('reaches its throw speed, which is faster than running', () => {
    expect(flight(1, { speed: 300 }).fastest).toBeGreaterThan(280);
    expect(flight(1, { speed: 300 }).fastest).toBeLessThan(320);
    expect(flight(1, { speed: 200 }).fastest).toBeGreaterThan(TUNING.run);
  });
  it('throws further when set faster', () => expect(flight(1, { speed: 400 }).far).toBeGreaterThan(flight(1, { speed: 220 }).far));
});

describe('fan', () => {
  it('pointing up lifts the player off the ground and holds them in the air', () => {
    for (const strength of [8, 14, 24]) {
      const w = room([put('gadget.fan', 10, 14, { range: 8, strength })], on(10, 14));
      play(w, 3);
      const { ys } = play(w, 2), low = (14 * TILE - PLAYER_H - Math.max(...ys)) / TILE;
      expect(low, `lowest point at strength ${strength}`).toBeGreaterThan(2);
      expect((14 * TILE - PLAYER_H - Math.min(...ys)) / TILE).toBeLessThan(9);
    }
  });
  it('lifts higher than a jump with its default settings', () => {
    const w = room([put('gadget.fan', 10, 14)], on(10, 14)), { ys } = play(w, 2);
    expect(ys[0]! - Math.min(...ys)).toBeGreaterThan(jumpFrom(room([], onFloor(5))).high);
  });
  it('pushes sideways, against a walking player too', () => {
    const right = room([turned('gadget.fan', 5, 13, 1)], onFloor(6)), left = room([turned('gadget.fan', 20, 13, 3)], onFloor(19));
    const a = right.player.x, b = left.player.x;
    play(right, 1, keys({ left: true })); play(left, 1);
    expect(right.player.x).toBeGreaterThan(a + 5);
    expect(left.player.x).toBeLessThan(b - TILE);
  });
  it('pointing down keeps jumps low', () => {
    const w = room([turned('gadget.fan', 10, 9, 2)], onFloor(10));
    expect(jumpFrom(w).high).toBeLessThan(jumpFrom(room([], onFloor(5))).high * 0.8);
  });
  it('does nothing beside or beyond its column', () => {
    const def = pieceDef('gadget.fan');
    for (const [col, row] of [[9, 10], [12, 10], [10, 7]] as const) {
      const w = room([put('gadget.fan', 10, 14, { range: 6 })], on(col, row));
      expect(def.force!(w.pieces[0]!, w.player, w), `at ${col},${row}`).toBeNull();
    }
  });
});

describe('black hole', () => {
  const pullAt = (tiles: number) => {
    const w = room([put('gadget.blackhole', 10, 6)], { x: (11 + tiles) * TILE - PLAYER_W / 2, y: 7 * TILE - PLAYER_H / 2 });
    return pieceDef('gadget.blackhole').force!(w.pieces[0]!, w.player, w);
  };
  it('pulls towards its middle, stronger when closer, and not at all far away', () => {
    expect(pullAt(2)!.x).toBeLessThan(0);
    expect(pullAt(-2)!.x).toBeGreaterThan(0);
    expect(-pullAt(1.5)!.x).toBeGreaterThan(-pullAt(2.5)!.x);
    expect(-pullAt(2.5)!.x).toBeGreaterThan(-pullAt(4)!.x);
    expect(pullAt(6)).toBeNull();
  });
  it('kills in its core, and pulls up players who are close below', () => {
    for (const row of [3, 9]) {
      const w = room([put('gadget.blackhole', 10, 6)], { x: 11 * TILE - PLAYER_W / 2, y: row * TILE - PLAYER_H / 2 });
      const { events } = play(w, 2);
      expect(events.some(e => e.type === 'die' && e.cause === 'hazard'), `from row ${row}`).toBe(true);
      expect(w.player.y).toBeLessThan(9 * TILE);
    }
  });
  it('can be survived at the edge of its pull', () => {
    const w = room([put('gadget.blackhole', 10, 6)], onFloor(3));
    play(w, 3, keys({ right: true }));
    expect(w.player.dead).toBe(false);
    expect(w.player.x).toBeGreaterThan(15 * TILE);
  });
  it('stretches jumps that pass underneath, and swallows those that come too close', () => {
    const held = { right: true, run: true }, plain = jumpFrom(room([], onFloor(8)), held).far;
    let best = 0, deaths = 0;
    // hung up at different heights, a few tiles after the take-off
    for (let row = 5; row <= 11; row++) for (let col = 10; col <= 13; col++) {
      const w = room([put('gadget.blackhole', col, row)], onFloor(8)), { far } = jumpFrom(w, held);
      if (w.player.dead) deaths++; else best = Math.max(best, far);
    }
    expect(best).toBeGreaterThan(plain + 1.5 * TILE);
    expect(best).toBeLessThan(plain * 3);
    expect(deaths).toBeGreaterThan(3);
  });
});

describe('portal', () => {
  it('brings the player to the other end with the same speed', () => {
    const w = room([put('gadget.portal', 10, 13, { dx: 10, dy: 0 })], onFloor(7));
    const { xs, vxs } = play(w, 1, keys({ right: true }));
    const jump = xs.findIndex((x, i) => i > 0 && x - xs[i - 1]! > 5 * TILE);
    expect(jump).toBeGreaterThan(0);
    expect(xs[jump]! - xs[jump - 1]!).toBeGreaterThan(9.5 * TILE);
    expect(vxs[jump]).toBeCloseTo(vxs[jump - 1]!, 0);
    expect(w.player.x).toBeGreaterThan(20 * TILE);
  });
  it('takes a player who only brushes the hole, and always lets them out inside the far end', () => {
    const stepAt = (dx: number, dy: number) => {
      const w = room([put('gadget.portal', 10, 5, { dx: 10, dy: 2 })], { x: 160 + dx, y: 80 + dy });
      w.player.vy = 1;
      const rt = w.pieces[0]!;
      rt.def.step!(rt, STEP, w);
      return { w, far: portalEnds(rt.piece)[1] };
    };
    expect(stepAt(-8, 9).w.player.x, 'the ring alone does nothing').toBe(152);
    for (const [dx, dy] of [[-5, 9], [11, 9], [3, -9], [3, 27]] as const) {
      const { w, far } = stepAt(dx, dy);
      expect(w.player.x >= far.x && w.player.x + PLAYER_W <= far.x + far.w, `sideways from ${dx},${dy}`).toBe(true);
      expect(w.player.y >= far.y && w.player.y + PLAYER_H <= far.y + far.h, `up and down from ${dx},${dy}`).toBe(true);
    }
  });
  it('works from the far end as well', () => {
    const w = room([put('gadget.portal', 10, 13, { dx: 10, dy: 0 })], onFloor(23));
    play(w, 1, keys({ left: true }));
    expect(w.player.x).toBeLessThan(11 * TILE);
  });
  it('does not send a player back who stays inside', () => {
    const w = room([put('gadget.portal', 10, 13, { dx: 10, dy: 0 })], onFloor(10));
    const { xs } = play(w, 2);
    expect(xs.filter((x, i) => i > 0 && Math.abs(x - xs[i - 1]!) > TILE)).toHaveLength(1);
    expect(w.player.x).toBeGreaterThan(19 * TILE);
  });
  it('keeps falling speed', () => {
    const w = room([put('gadget.portal', 5, 11, { dx: 12, dy: -8 })], on(5, 5));
    const { ys } = play(w, 1.2), up = ys.findIndex((y, i) => i > 0 && y < ys[i - 1]! - 4 * TILE);
    expect(up).toBeGreaterThan(0);
    expect(ys[up + 1]! - ys[up]!).toBeGreaterThan(3);
    expect(w.player.x).toBeCloseTo(on(17, 0).x, 0);
  });
  it('always has two separate ends inside the level', () => {
    for (let col = 0; col < COLS; col++) for (const row of [0, 8, ROWS - 2]) for (const dx of [-20, -1, 0, 1, 7, 20]) for (const dy of [-12, 0, 1, 12]) {
      const [a, b] = portalEnds(put('gadget.portal', col, row, { dx, dy })), at = `${col},${row} by ${dx},${dy}`;
      expect(b.x >= 0 && b.y >= 0 && b.x + b.w <= COLS * TILE && b.y + b.h <= ROWS * TILE, at).toBe(true);
      expect(Math.abs(a.x - b.x) >= a.w || Math.abs(a.y - b.y) >= a.h, at).toBe(true);
    }
  });
  it('behaves the same everywhere its reach stays inside the level', () => {
    const { reach } = pieceDef('gadget.portal');
    for (const dx of [-12, -1, 3, 12]) for (const dy of [-8, 0, 5]) {
      const offsets = new Set<string>();
      for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS - 1; row++) {
        const p = put('gadget.portal', col, row, { dx, dy }), r = reach(p), [a, b] = portalEnds(p);
        if (r.x >= 0 && r.y >= 0 && r.x + r.w <= COLS * TILE && r.y + r.h <= ROWS * TILE) offsets.add(`${b.x - a.x},${b.y - a.y}`);
      }
      expect(offsets.size, `${dx},${dy}`).toBe(1);
    }
  });
  it('leaves the player alone while they wait in debug mode', () => {
    const w = room([put('gadget.portal', 10, 13)], onFloor(10)), x = w.player.x;
    for (const rt of w.pieces) rt.def.step!(rt, STEP, w);
    expect(w.player.x).toBe(x);
  });
});

describe('air jump', () => {
  /** Jump, then press jump again near the top. */
  const twice = (pieces: Piece[], secondAt = 20) => {
    const w = room(pieces, onFloor(10));
    play(w, 0.3);
    const { ys } = play(w, 1.5, i => keys({ jump: i < 14 || (i >= secondAt && i < secondAt + 10) }));
    return FLOOR - PLAYER_H - Math.min(...ys);
  };
  it('gives one more jump in mid-air', () => {
    expect(twice([put('gadget.refresher', 10, 12)])).toBeGreaterThan(twice([]) + 1.5 * TILE);
  });
  it('does nothing without a new press', () => {
    const w = room([put('gadget.refresher', 10, 12)], onFloor(10));
    expect(jumpFrom(w).high).toBeCloseTo(jumpFrom(room([], onFloor(10))).high, 1);
    expect(w.pieces[0]!.state.wait).toBe(0);
  });
  /** Falls past it, 6 px beside the picture. `at`: when jump is pressed, in ticks after leaving the picture's height behind. */
  const fallPast = (at: number, pieces: Piece[] = [], x = 11 * TILE + 6) => {
    const w = room([put('gadget.refresher', 10, 6), ...pieces], { x, y: 3 * TILE }), under = 7 * TILE;
    let past = 0;
    for (let t = 0; t < 60; t++) {
      if (w.player.y > under) past++;
      const due = at < 0 ? w.player.y + PLAYER_H + w.player.vy * STEP * -at > 6 * TILE : past > at;
      stepWorld(w, keys({ jump: due }));
      if (w.pieces[0]!.state.kick) return true;
    }
    return false;
  };
  it('is easy to catch: beside the picture, a little early and a little late, but not long after', () => {
    for (const at of [-6, -3, 0, 2, 5]) expect(fallPast(at), `pressed at ${at}`).toBe(true);
    expect(fallPast(20)).toBe(false);
    expect(fallPast(0, [], 13 * TILE)).toBe(false);
  });
  it('two of them side by side answer to one press like one of them', () => {
    const both = [put('gadget.refresher', 10, 12), { ...put('gadget.refresher', 11, 12), id: 2 }];
    expect(twice(both)).toBeCloseTo(twice(both.slice(0, 1)), 1);
    const w = room(both, { x: 11 * TILE - PLAYER_W / 2, y: 12 * TILE });
    play(w, 0.25, i => keys({ jump: i > 6 }));
    expect(w.pieces.filter(rt => rt.state.wait as number > 0)).toHaveLength(1);
  });
  it('leaves a press to the ground that is about to answer to it', () => {
    // right above the floor: landing comes first
    const jumps = (pieces: Piece[]) => {
      const w = room(pieces, { x: 10 * TILE, y: FLOOR - PLAYER_H - 12 });
      w.player.vy = 200;
      return play(w, 0.3, () => keys({ jump: true })).ys;
    };
    expect(jumps([put('gadget.refresher', 10, 13)])).toEqual(jumps([]));
  });
  it('and to a wall', () => {
    const wall = { ...put('block.wall', 12, 4), id: 2, rows: 10 };
    const jumps = (pieces: Piece[]) => {
      const w = room(pieces, { x: 12 * TILE - PLAYER_W - 10, y: 8 * TILE });
      w.player.vx = 120;
      const run = play(w, 0.4, i => keys({ right: true, run: true, jump: i > 0 }));
      expect(run.events.some(e => e.type === 'walljump')).toBe(true);
      return run.ys;
    };
    expect(jumps([wall, put('gadget.refresher', 11, 8)])).toEqual(jumps([wall]));
  });
  it('needs time to recharge', () => {
    const w = room([put('gadget.refresher', 10, 12, { recharge: 1 })], on(10, 13));
    stepWorld(w, keys());
    w.player.coyote = 0;
    stepWorld(w, keys({ jump: true }));
    stepWorld(w, keys({ jump: true }));
    expect(w.player.vy).toBeLessThan(-200);
    expect(w.pieces[0]!.state.wait).toBeGreaterThan(0.9);
    play(w, 1.1);
    expect(w.pieces[0]!.state.wait).toBe(0);
  });
});

describe('slow-fall field', () => {
  const field = () => put('gadget.feather', 8, 4, { fall: 3 }, { cols: 5, rows: 8 });
  it('limits how fast the player falls inside it', () => {
    const w = room([field()], on(10, 5));
    let fastest = 0;
    play(w, 1.5, (_, now) => { if (now.player.y < 11 * TILE) fastest = Math.max(fastest, now.player.vy); return keys(); });
    expect(fastest).toBeLessThan(3.5 * TILE);
    expect(fastest).toBeGreaterThan(2.5 * TILE);
  });
  it('makes jumps longer but not higher', () => {
    const wide = put('gadget.feather', 4, 9, {}, { cols: 24, rows: 6 });
    const slow = jumpFrom(room([wide], onFloor(6)), { right: true }), plain = jumpFrom(room([], onFloor(6)), { right: true });
    expect(slow.far).toBeGreaterThan(plain.far * 1.5);
    expect(slow.high).toBeCloseTo(plain.high, 0);
  });
});

describe('the room gadgets take up', () => {
  const area = (list: { w: number; h: number }[]) => list.reduce((sum, r) => sum + r.w * r.h, 0) / TILE ** 2;
  it('is much less than their effect for black hole, fan, portal and field', () => {
    for (const type of ['gadget.blackhole', 'gadget.fan', 'gadget.portal', 'gadget.feather']) {
      const p = put(type, 12, 8);
      expect(area(occupied(p)), type).toBeLessThan(area([pieceDef(type).reach(p)]) / 3);
    }
  });
  it('stays inside their reach, at every size and setting', () => {
    for (const def of GADGETS) for (const end of ['min', 'max'] as const) for (const size of [def.minSize ?? def.size, def.maxSize ?? def.size]) {
      const p = put(def.type, 14, 8, Object.fromEntries((def.params ?? []).map(s => [s.key, s[end]])), size), reach = def.reach(p);
      expect(occupied(p).length).toBeGreaterThan(0);
      for (const r of occupied(p)) {
        expect(r.x >= reach.x && r.y >= reach.y && r.x + r.w <= reach.x + reach.w && r.y + r.h <= reach.y + reach.h, `${def.type} at ${end}`).toBe(true);
      }
    }
  });
  it('of a portal is its two ends, with nothing in between', () => {
    const p = put('gadget.portal', 4, 10, { dx: 9, dy: -2 });
    expect(occupied(p)).toEqual(portalEnds(p));
  });
  it('of a black hole leaves space around the deadly core', () => {
    const p = put('gadget.blackhole', 12, 8), [space] = occupied(p), core = pieceDef(p.type).colliders({ piece: p, def: pieceDef(p.type), state: {} })[0]!;
    expect(core.x - space!.x).toBeGreaterThanOrEqual(TILE / 2);
    expect(space!.y + space!.h - core.y - core.h).toBeGreaterThanOrEqual(TILE / 2);
  });
});

describe('every gadget', () => {
  it('is a gadget with sensible settings', () => {
    for (const def of GADGETS) {
      expect(def.role).toBe('gadget');
      expect(def.type).toMatch(/^gadget\./);
      for (const p of def.params ?? []) {
        expect(p.default, `${def.type} ${p.key}`).toBeGreaterThanOrEqual(p.min);
        expect(p.default, `${def.type} ${p.key}`).toBeLessThanOrEqual(p.max);
        const steps = (p.default - p.min) / p.step;
        expect(Math.abs(steps - Math.round(steps)), `${def.type} ${p.key} default sits on a step`).toBeLessThan(1e-6);
      }
    }
  });
  it('survives its smallest and largest settings', () => {
    for (const def of GADGETS) for (const end of ['min', 'max'] as const) for (const size of [def.minSize ?? def.size, def.maxSize ?? def.size]) {
      const params = Object.fromEntries((def.params ?? []).map(p => [p.key, p[end]]));
      const w = room([put(def.type, 10, 8, params, size)], on(10, 7));
      play(w, 2, i => keys({ right: i % 40 < 20, left: i % 40 > 30, jump: i % 25 < 8 }));
      expect([w.player.x, w.player.y, w.player.vx, w.player.vy].every(Number.isFinite), `${def.type} at ${end}`).toBe(true);
    }
  });
  it('plays the same from a copy', () => {
    for (const def of GADGETS) {
      const input = (i: number) => keys({ right: i % 30 < 22, jump: i % 20 < 6 });
      const a = room([put(def.type, 10, 13)], on(9, 11));
      play(a, 0.3, input);
      const b = cloneWorld(a);
      play(a, 2, input); play(b, 2, input);
      expect(b.player, def.type).toEqual(a.player);
      expect(b.pieces[0]!.state, def.type).toEqual(a.pieces[0]!.state);
    }
  });
});
