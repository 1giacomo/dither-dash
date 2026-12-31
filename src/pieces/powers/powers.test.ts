import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W, STEP, TILE } from '../../core/constants';
import { overlaps, pieceRect } from '../../core/geometry';
import type { InputFrame, Level, Piece, SimEvent, World } from '../../core/types';
import { mapById, MAPS } from '../../maps';
import { cloneWorld, createWorld, stepWorld, worldColliders } from '../../sim/world';
import { makePiece, PIECES } from '..';
import { give, POWER, timeScale } from './act';
import { ICONS } from './icons';
import { AIR_JUMP, BLINK, DASH, FREEZE, GLIDER, JETPACK, POWERS, SHIELD, SLOW } from './kinds';

const keys = (over: Partial<InputFrame> = {}): InputFrame =>
  ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });
const NONE = keys(), JUMP = keys({ jump: true }), RIGHT = keys({ right: true, run: true });

/** First light: ground on the left up to column 2, two rows lower up to column 7, then a gap over the void. Rows count from here: the top of the ground is at 13. */
const TOP = mapById('first-light').starts[0]!.row - 12;
const at = (type: string, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, 1, col, row + TOP), ...extra });
const world = (...pieces: Piece[]): World => createWorld({
  mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 1, row: 12 + TOP }, goal: { col: 30, row: 12 + TOP },
  pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })),
} satisfies Level);
const type = (id: number): string => `power.${POWERS.find(k => k.id === id)!.key}`;
/** A world whose player has just picked this up at the start, and stands on the ground. */
function having(id: number, ...others: Piece[]): World {
  const w = world(at(type(id), 1, 12), ...others);
  play(w, 3);
  expect(w.player.power).toBe(id);
  return w;
}
function play(w: World, ticks: number, input: InputFrame | ((t: number) => InputFrame) = NONE): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; t < ticks; t++) out.push(...stepWorld(w, typeof input === 'function' ? input(t) : input));
  return out;
}
/** Goes on until this is true. Fails instead of running forever. */
function until(w: World, done: () => boolean, input: InputFrame = NONE): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = 0; !done(); t++) {
    if (t > 600) throw new Error(`Never happened: ${done}`);
    out.push(...stepWorld(w, input));
  }
  return out;
}
const powerEvents = (events: SimEvent[], what: string) => events.filter(e => e.type === 'power' && e.what === what);
/** Jump, let go at the top and be in the air with nothing pressed. */
function inAir(w: World, over: Partial<InputFrame> = {}): void {
  play(w, 22, keys({ jump: true, ...over }));
  play(w, 1, keys(over));
  expect(w.player.grounded).toBe(false);
}
const highest = (w: World, ticks: number, input: InputFrame): number => {
  let top = w.player.y;
  for (let t = 0; t < ticks; t++) { stepWorld(w, input); top = Math.min(top, w.player.y); }
  return top;
};

describe('picking up', () => {
  it('gives the power-up once, says so, and the next one replaces it', () => {
    const w = world(at('power.dash', 1, 12), at('power.shield', 3, 12));
    expect(powerEvents(play(w, 5), 'get')).toHaveLength(1);
    expect(w.player).toMatchObject({ power: DASH, powerLeft: 3, powerFull: 3 });
    expect(powerEvents(play(w, 60), 'get')).toHaveLength(0);
    play(w, 60, RIGHT);
    expect(w.player.power).toBe(SHIELD);
  });
  it('a new world starts without one, and with everything lying there again', () => {
    const w = having(JETPACK), again = createWorld(w.level);
    expect(w.pieces[0]!.state.there).toBe(false);
    expect(again.player.power).toBe(0);
    expect(again.pieces[0]!.state.there).toBe(true);
  });
  it('a level that still has a save point starts without it', () => {
    const w = world({ ...at('power.shield', 1, 12), type: 'power.save' }, at('platform.plain', 8, 8));
    expect(w.pieces.map(rt => rt.piece.type)).toEqual(['platform.plain']);
    expect(PIECES.some(d => d.type === 'power.save')).toBe(false);
  });
  it('every power-up has a name, a picture and state that can be copied', () => {
    for (const k of POWERS) {
      expect(ICONS[k.id]).toHaveLength(10);
      for (const row of ICONS[k.id]!) expect(row).toMatch(/^[wpsgo.]{10}$/);
      for (const v of Object.values(having(k.id).player)) expect(['number', 'boolean']).toContain(typeof v);
    }
  });
});

describe('whoever ignores a power-up moves as if it was not there', () => {
  // walk, run, jump, short jumps and jumps held all the way, but never a second press in mid-air.
  // Holding on is how a jetpack is used, so whoever ignores that one lets go a little earlier
  const script = (t: number, long: number): InputFrame => {
    const s = t % 150;
    return keys({ right: s < 70, left: s >= 80 && s < 145, run: s % 40 < 25, jump: (s >= 10 && s < 10 + long) || (s >= 90 && s < 97) });
  };
  for (const kind of POWERS) it(kind.name, () => {
    const long = kind.id === JETPACK ? 12 : 30;
    const plain = world(), other = having(kind.id);
    play(plain, 3);
    for (let t = 0; t < 600; t++) {
      stepWorld(plain, script(t, long)); stepWorld(other, script(t, long));
      if (plain.player.dead) break;
      const { x, y, vx, vy, grounded } = other.player;
      expect({ x, y, vx, vy, grounded }).toEqual({ x: plain.player.x, y: plain.player.y, vx: plain.player.vx, vy: plain.player.vy, grounded: plain.player.grounded });
    }
  });
});

describe('the same inputs give the same result, also from a copy in the middle of it', () => {
  for (const kind of POWERS) it(kind.name, () => {
    const hazard = at('hazard.saw', 9, 11), mover = at('platform.moving', 7, 13);
    const input = (t: number): InputFrame => keys({ right: t % 90 < 60, run: true, jump: t % 17 < 9 });
    const a = having(kind.id, hazard, mover), b = having(kind.id, hazard, mover);
    play(a, 25, input); play(b, 25, input);
    const c = cloneWorld(a);
    play(a, 200, input);
    play(b, 200, input);
    play(c, 200, input);
    for (const w of [b, c]) {
      expect(w.player).toEqual(a.player);
      expect(w.pieces.map(p => p.state)).toEqual(a.pieces.map(p => p.state));
    }
  });
});

describe('jetpack', () => {
  const FUEL = POWERS.find(k => k.id === JETPACK)!.amount!.default;
  it('takes over from the jump while the key is still held, without a jolt', () => {
    const w = having(JETPACK), plain = world(), speeds: number[] = [], events: SimEvent[] = [];
    play(plain, 3);
    for (let t = 0; t < 40; t++) {
      events.push(...stepWorld(w, JUMP));
      stepWorld(plain, JUMP);
      speeds.push(w.player.vy);
      // until then it is the jump everybody knows
      if (!powerEvents(events, 'use').length) expect(w.player.vy).toBe(plain.player.vy);
    }
    expect(powerEvents(events, 'use')).toHaveLength(1);
    // slower and slower until it climbs at its own speed, and never slower than that
    speeds.forEach((v, t) => { if (t) expect(v).toBeGreaterThanOrEqual(speeds[t - 1]!); });
    expect(Math.max(...speeds)).toBeCloseTo(-POWER.rise, 5);
  });
  it('climbs until the fuel is gone', () => {
    const w = having(JETPACK), floor = w.player.y;
    play(w, 60, JUMP);
    expect(w.player.powerOn).toBe(true);
    expect(w.player.powerLeft).toBeCloseTo(FUEL - 48 * STEP, 1);
    w.player.y = 6 * TILE; // or it would run out of picture before it runs out of fuel
    const from = w.player.y, events = play(w, 40, JUMP);
    expect(from - w.player.y).toBeCloseTo(40 * STEP * POWER.rise, 0);
    expect(floor - w.player.y).toBeGreaterThan(4 * TILE);
    expect(powerEvents([...events, ...play(w, 60, JUMP)], 'end')).toHaveLength(1);
    expect(w.player.power).toBe(0);
  });
  it('leaves a short tap a short hop, which burns nothing', () => {
    for (const ticks of [1, 4, 8, 12]) {
      const w = having(JETPACK), plain = world(), tap = (t: number) => keys({ jump: t < ticks });
      play(plain, 3);
      expect(highest(w, 60, NONE)).toBe(highest(plain, 60, NONE));
      const events = play(w, 60, tap);
      play(plain, 60, tap);
      expect(w.player.powerLeft).toBe(FUEL);
      expect(powerEvents(events, 'use')).toHaveLength(0);
      expect(w.player.landed).toBe(plain.player.landed);
    }
  });
  it('burns nothing on the ground or after letting go', () => {
    const w = having(JETPACK);
    play(w, 10, RIGHT);
    expect(w.player).toMatchObject({ powerLeft: FUEL, grounded: true });
    play(w, 30, keys({ left: true }));
    play(w, 25, JUMP);
    const left = w.player.powerLeft;
    expect(left).toBeLessThan(FUEL);
    play(w, 90);
    expect(w.player.powerLeft).toBe(left);
    expect(w.player.grounded).toBe(true);
  });
  it('still starts with a press in mid-air, and catches a fall', () => {
    const w = having(JETPACK);
    play(w, 8, JUMP);
    until(w, () => w.player.vy > 100);
    expect(w.player.powerLeft).toBe(FUEL);
    expect(powerEvents(play(w, 1, JUMP), 'use')).toHaveLength(1);
    play(w, 20, JUMP);
    expect(w.player.vy).toBeLessThan(0);
  });
  it('picked up in the middle of a jump, it goes on from that jump without another press', () => {
    const w = world(at('power.jetpack', 1, 10)), plain = world();
    play(w, 3); play(plain, 3);
    let lit = 0;
    for (let t = 1; t <= 60 && !lit; t++) {
      const events = stepWorld(w, JUMP);
      stepWorld(plain, JUMP);
      if (powerEvents(events, 'use').length) lit = t; else expect(w.player.y, 'until then it is the same jump').toBe(plain.player.y);
    }
    expect(lit).toBeGreaterThan(0);
    play(w, 30, JUMP); play(plain, 30, JUMP);
    expect(w.player.y).toBeLessThan(plain.player.y - 20);
    expect(w.player.powerLeft).toBeLessThan(FUEL);
  });
  it('picked up in a fall with jump held, it catches the fall at once', () => {
    const fall = (input: InputFrame) => {
      const w = world(at('power.jetpack', 1, 10));
      Object.assign(w.player, { y: 60, vy: 100, grounded: false, jumpHeld: true });
      until(w, () => w.player.power === JETPACK, input);
      play(w, 20, input);
      return w.player;
    };
    expect(fall(JUMP).vy).toBeLessThan(0);
    expect(fall(keys({})), 'nobody holds jump: nothing starts').toMatchObject({ powerLeft: FUEL, powerOn: false });
  });
  it('goes on from a jump off a wall as well', () => {
    const w = having(JETPACK, at('block.wall', 3, 3, { rows: 10 }));
    play(w, 10, keys({ jump: true, right: true }));
    play(w, 8, keys({ right: true }));
    expect(w.player.wall).toBe(1);
    const from = w.player.y, events = play(w, 60, keys({ jump: true, right: true }));
    expect(events.some(e => e.type === 'walljump')).toBe(true);
    expect(powerEvents(events, 'use')).toHaveLength(1);
    expect(from - w.player.y).toBeGreaterThan(6 * TILE);
  });
  it('leaves a jump off a wall exactly as it is with empty hands, also when it is pressed early, and climbs only after it', () => {
    let early = 0, climbed = 0;
    for (let press = 10; press < 32; press++) {
      const jet = having(JETPACK, at('block.wall', 5, 3, { rows: 10 }));
      play(jet, press, t => keys({ right: true, run: true, jump: t < 9 }));
      if (jet.player.wall || jet.player.wallCoyote) continue; // at the wall already
      const bare = cloneWorld(jet), { powerLeft } = jet.player, input = keys({ right: true, run: true, jump: true });
      give(bare.player, 0, 0);
      let off = false;
      for (let t = 0; t < 30; t++) {
        const plain = play(bare, 1, input), events = play(jet, 1, input);
        if (jet.player.powerLeft < powerLeft) break;
        expect(events, `pressed at ${press}, tick ${t}`).toEqual(plain);
        for (const n of ['x', 'y', 'vx', 'vy'] as const) expect(jet.player[n]).toBe(bare.player[n]);
        off ||= events.some(e => e.type === 'walljump');
      }
      if (!off) continue;
      early++;
      if (jet.player.powerLeft < powerLeft) climbed++;
    }
    expect(early).toBeGreaterThan(2);
    expect(climbed).toBeGreaterThan(2);
  });
  it('waits while a leap carries the player from wall to wall', () => {
    const walls = [at('block.wall', 0, 2, { rows: 11 }), at('block.wall', 6, 2, { rows: 11 }), at('platform.plain', 3, 13, { cols: 3 })];
    const w = having(JETPACK, ...walls), plain = world(...walls);
    play(plain, 3);
    // up to the right wall, then off it with the key let go: jump alone carries them across
    const script = (t: number) => (t < 40 ? keys({ right: true, jump: t >= 28 && t < 38 }) : keys({ jump: t >= 44 }));
    let leaps = 0;
    for (let t = 0; t < 90; t++) {
      stepWorld(w, script(t)); stepWorld(plain, script(t));
      if (plain.player.leap) leaps++;
      if (leaps && !plain.player.leap) break;
      expect([w.player.x, w.player.y, w.player.vy]).toEqual([plain.player.x, plain.player.y, plain.player.vy]);
    }
    expect(leaps).toBeGreaterThan(8);
    expect(w.player.powerLeft).toBe(FUEL);
    play(w, 30, JUMP);
    expect(w.player.powerLeft, 'still held on the other side: now it climbs').toBeLessThan(FUEL);
  });
  it('goes over the top of the picture like a jump, and comes down again', () => {
    const w = having(JETPACK);
    play(w, 25, JUMP);
    w.player.y = 40;
    expect(highest(w, 120, JUMP)).toBeLessThan(-60);
    until(w, () => w.player.grounded, JUMP);
    expect(w.player).toMatchObject({ dead: false, grounded: true });
  });
});

describe('glider', () => {
  it('holds the player up while falling, and only then', () => {
    const w = having(GLIDER);
    inAir(w);
    play(w, 2, JUMP);
    expect(w.player.powerLeft).toBe(1.5);
    play(w, 33, JUMP);
    expect(w.player.vy).toBeCloseTo(POWER.glide, 0);
    play(w, 6);
    expect(w.player.vy).toBeGreaterThan(POWER.glide * 1.5);
  });
});

describe('double jump', () => {
  it('jumps again in mid-air, as high as the first time, twice', () => {
    const once = having(AIR_JUMP), floor = once.player.y;
    const single = floor - highest(cloneWorld(once), 60, JUMP);
    inAir(once);
    const from = once.player.y, double = from - highest(once, 24, JUMP);
    expect(double).toBeGreaterThan(single * 0.95);
    expect(double).toBeLessThan(single * 1.05);
    expect(once.player.powerLeft).toBe(1);
    play(once, 1);
    expect(powerEvents(play(once, 5, JUMP), 'end')).toHaveLength(1);
    expect(once.player.power).toBe(0);
    play(once, 1);
    const before = once.player.vy;
    play(once, 2, JUMP);
    expect(once.player.vy).toBeGreaterThan(before); // the third press does nothing
  });
  it('can be cut short like any jump', () => {
    const w = having(AIR_JUMP);
    inAir(w);
    const long = cloneWorld(w);
    play(w, 3, JUMP);
    expect(highest(w, 30, NONE)).toBeGreaterThan(highest(long, 30, JUMP) + TILE);
  });
});

describe('dash', () => {
  it('shoots ahead in a straight line and goes on at running speed', () => {
    const w = having(DASH);
    inAir(w);
    const { x, y } = w.player;
    play(w, 9, JUMP);
    expect(w.player.y).toBeCloseTo(y, 0);
    expect(w.player.x - x).toBeGreaterThan(2.5 * TILE);
    expect(w.player.x - x).toBeLessThan(3.5 * TILE);
    play(w, 2, RIGHT);
    expect(w.player.vx).toBeLessThan(160);
    expect(w.player.powerLeft).toBe(2);
  });
  it('goes where the keys point', () => {
    const w = having(DASH);
    play(w, 60, keys({ right: true }));
    inAir(w);
    const { x } = w.player;
    play(w, 6, keys({ jump: true, left: true }));
    expect(w.player.x).toBeLessThan(x - TILE);
  });
  it('stops at walls', () => {
    const w = having(DASH, at('block.wall', 4, 8, { rows: 5 }));
    inAir(w, { right: true });
    play(w, 20, keys({ jump: true, right: true }));
    expect(w.player.x).toBeLessThanOrEqual(4 * TILE - PLAYER_W + 0.01);
    expect(w.player.dash).toBe(0);
  });
});

describe('blink', () => {
  it('goes 4 tiles ahead at once, through walls', () => {
    const w = having(BLINK, at('block.wall', 3, 7, { rows: 6 }));
    inAir(w);
    const { x } = w.player;
    const events = play(w, 1, keys({ jump: true, right: true }));
    expect(powerEvents(events, 'use')).toHaveLength(1);
    expect(w.player.x - x).toBeGreaterThan(3.8 * TILE);
    expect(w.player.powerLeft).toBe(1);
  });
  it('never ends inside a wall, in a hazard or outside the level', () => {
    const blocks = Array.from({ length: 5 }, (_, i) => at(i % 2 ? 'hazard.saw' : 'block.single', 3 + i, 10, { cols: 1, rows: 1 }));
    let blinks = 0;
    for (let wait = 0; wait < 30; wait++) for (const dir of ['left', 'right'] as const) {
      const w = having(BLINK, ...blocks);
      play(w, wait, keys({ right: true }));
      play(w, 14, JUMP);
      play(w, 1);
      const before = w.player.powerLeft;
      play(w, 1, keys({ jump: true, [dir]: true }));
      const box = { x: w.player.x + 0.1, y: w.player.y + 0.1, w: PLAYER_W - 0.2, h: PLAYER_H - 0.2 };
      if (w.player.powerLeft === before) continue;
      blinks++;
      expect(w.player.dead).toBe(false);
      for (const b of blocks) if (b.type === 'block.single') expect(overlaps(box, pieceRect(b))).toBe(false);
      expect(w.player.x).toBeGreaterThanOrEqual(0);
    }
    expect(blinks).toBeGreaterThan(20);
  });
  it('is not used up when there is nowhere to go', () => {
    const w = having(BLINK);
    play(w, 40, keys({ left: true }));
    inAir(w);
    play(w, 1, keys({ jump: true, left: true }));
    expect(w.player.powerLeft).toBe(2);
  });
});

describe('jump means the ground, a wall or a gadget first', () => {
  it('right after leaving an edge and right before landing', () => {
    const w = having(AIR_JUMP);
    for (let t = 0; t < 200 && w.player.grounded; t++) stepWorld(w, RIGHT);
    play(w, 2, RIGHT);
    expect(play(w, 1, keys({ right: true, run: true, jump: true })).some(e => e.type === 'jump')).toBe(true);
    expect(w.player.powerLeft).toBe(2);

    const v = having(AIR_JUMP), floor = v.player.y;
    inAir(v);
    until(v, () => floor - v.player.y <= 8 && v.player.vy > 0);
    expect(play(v, 6, JUMP).some(e => e.type === 'jump')).toBe(true);
    expect(v.player.powerLeft).toBe(2);
  });
  it('at a wall it is a wall jump', () => {
    const w = having(DASH, at('block.wall', 3, 7, { rows: 6 }));
    inAir(w, { right: true });
    play(w, 6, keys({ right: true }));
    expect(play(w, 2, keys({ right: true, jump: true })).some(e => e.type === 'walljump')).toBe(true);
    expect(w.player.powerLeft).toBe(3);
  });
  it('also when it is pressed a little before touching the wall, exactly as with empty hands', () => {
    // against the wall in front, and across from one wall to the other
    const walls = [at('block.wall', 5, 6, { rows: 7 }), at('block.wall', 1, 3, { rows: 5 })];
    /** Jump to the wall, press at this tick, hold on, and note every wall jump. */
    const run = (w: World, press: number, again: number): string[] => {
      const seen: string[] = [];
      play(w, 40, t => {
        seen.push(`${w.player.x} ${w.player.y} ${w.player.vx} ${w.player.vy}`);
        return keys({ right: true, run: true, jump: t < 12 || (t >= press && t < press + 5) || t >= again });
      }).forEach(e => { if (e.type === 'walljump') seen.push('wall jump'); });
      return seen;
    };
    let early = 0;
    for (let press = 14; press < 34; press++) {
      const again = press + 14, bare = world(...walls);
      play(bare, 3);
      const wanted = run(bare, press, again);
      if (!wanted.includes('wall jump')) continue;
      early++;
      for (const id of [JETPACK, GLIDER, AIR_JUMP, DASH, BLINK]) {
        const w = world(...walls);
        play(w, 3);
        give(w.player, id, 2);
        const got = run(w, press, again);
        expect(got.includes('wall jump'), `${type(id)}, pressed at ${press}`).toBe(true);
        expect(got.slice(0, press + 5), `${type(id)}, pressed at ${press}`).toEqual(wanted.slice(0, press + 5));
      }
    }
    expect(early).toBeGreaterThan(5);
  });
  it('an air jump gadget is used before a double jump', () => {
    const w = having(AIR_JUMP, at('gadget.refresher', 1, 10));
    play(w, 14, JUMP);
    play(w, 1);
    play(w, 4, JUMP);
    expect(w.player.vy).toBeLessThan(-150);
    expect(w.player.powerLeft).toBe(2);
  });
  it('but not above something deadly: there the power-up helps', () => {
    const w = having(AIR_JUMP, at('hazard.spikes', 3, 12, { cols: 3 }));
    w.player.x = 56; w.player.y = 150 + TOP * TILE; w.player.vy = 250; w.player.grounded = false; w.player.coyote = 0;
    until(w, () => w.player.y + PLAYER_H >= 184 + TOP * TILE);
    play(w, 3, JUMP);
    expect(w.player.powerLeft).toBe(1);
    expect(w.player.dead).toBe(false);
  });
});

describe('invincible', () => {
  /** Stands in spikes. How many ticks until it is over. */
  const survives = (amount: number): number => {
    const w = world(at('power.star', 1, 12, { params: { amount } }), at('hazard.spikes', 1, 12));
    let t = 0;
    while (!w.player.dead && t < 1000) { stepWorld(w, NONE); t++; }
    return t;
  };
  it('lasts one second, and then hazards kill again', () => {
    const w = world(at('power.star', 1, 12));
    expect(w.pieces[0]!.piece.params.amount).toBe(1);
    expect(survives(1)).toBeGreaterThanOrEqual(60);
    expect(survives(1)).toBeLessThanOrEqual(62);
    expect(survives(2)).toBeGreaterThanOrEqual(120);
  });
  it('does not help against the void', () => {
    const w = world(at('power.star', 1, 12, { params: { amount: 5 } }));
    play(w, 3);
    for (let t = 0; t < 280 && !w.player.dead; t++) stepWorld(w, RIGHT);
    expect(w.player.dead).toBe(true);
  });
});

describe('shield', () => {
  const spikes = (hits: number) => world(at('power.shield', 1, 12, { params: { amount: hits } }), at('hazard.spikes', 1, 12));
  it('takes one hit, leaves time to get away, and is gone', () => {
    const w = spikes(1), events = play(w, 30);
    expect(powerEvents(events, 'hit')).toHaveLength(1);
    expect(w.player).toMatchObject({ dead: false, power: 0 });
    play(w, 60);
    expect(w.player.dead).toBe(true);
  });
  it('can take more hits', () => {
    const w = spikes(3), events = play(w, 130);
    expect(powerEvents(events, 'hit')).toHaveLength(3);
    expect(w.player.dead).toBe(false);
  });
});

describe('freeze', () => {
  it('stops everything but the player for its time, then all goes on as if nothing had been', () => {
    const pieces = [at('platform.moving', 7, 11), at('hazard.sawtrack', 12, 8), at('gadget.fan', 20, 12)];
    const w = having(FREEZE, ...pieces), calm = world(...pieces);
    play(calm, w.tick);
    const before = JSON.stringify(w.pieces.slice(1).map(p => p.state));
    play(w, 100, JUMP);
    expect(JSON.stringify(w.pieces.slice(1).map(p => p.state))).toBe(before);
    play(w, 81);
    expect(w.player.power).toBe(0);
    // from here on exactly what would have happened 180 ticks earlier
    const lost = Math.round(w.tick - w.time * 60);
    expect(lost).toBe(180);
    until(calm, () => calm.tick >= w.tick - lost);
    expect(w.pieces.slice(1).map(p => p.state)).toEqual(calm.pieces.map(p => p.state));
  });
  it('carries nobody who stands on a moving platform', () => {
    const w = world(at('platform.moving', 1, 10, { cols: 3, params: { vertical: 0, distance: 5, speed: 4, phase: 0 } }), at('power.freeze', 2, 9));
    w.player.y = (10 + TOP) * TILE - PLAYER_H;
    until(w, () => w.player.power > 0);
    const { x } = w.player;
    play(w, 60);
    expect(w.player.x).toBeCloseTo(x, 5);
    expect(w.player.grounded).toBe(true);
  });
  it('makes everything harmless that can kill, but the void', () => {
    for (const def of PIECES.filter(d => d.role === 'hazard')) {
      // right on top of the player, for longer than a hazard needs to go through what it does
      const w = world(at(def.type, 1, 11));
      give(w.player, FREEZE, 5);
      play(w, 200);
      expect(w.player.dead, def.type).toBe(false);
      const { colliders, owners } = worldColliders(w);
      expect(colliders.some((c, i) => c.kind === 'hazard' && owners[i]), def.type).toBe(false);
    }
    const w = having(FREEZE);
    w.player.powerLeft = w.player.powerFull = 8;
    for (let t = 0; t < 400 && !w.player.dead; t++) stepWorld(w, RIGHT);
    expect(w.player.dead).toBe(true);
    expect(w.player.power).toBe(FREEZE);
  });
  it('one can still stand on what one could stand on', () => {
    const w = world(at('platform.moving', 1, 10, { cols: 3 }));
    give(w.player, FREEZE, 5);
    w.player.y = (9 + TOP) * TILE - PLAYER_H;
    play(w, 60);
    expect(w.player).toMatchObject({ grounded: true, groundPiece: w.pieces[0]!.piece.id });
  });
  it('leaves time to get away when it ends, and when something else is picked up', () => {
    const spikes = () => { const w = world(at('hazard.spikes', 1, 12)); give(w.player, FREEZE, 0.5); return w; };
    const w = spikes();
    until(w, () => !w.player.power);
    const from = w.tick;
    play(w, Math.round(POWER.grace * 60) - 2);
    expect(w.player.dead).toBe(false);
    until(w, () => w.player.dead);
    expect(w.tick - from).toBeLessThan(POWER.grace * 60 + 3);
    const other = spikes();
    play(other, 5);
    give(other.player, DASH, 3);
    play(other, 40);
    expect(other.player.dead).toBe(false);
  });
  it('switches off wind and pull', () => {
    const w = having(FREEZE, at('gadget.blackhole', 4, 9));
    const { x } = w.player;
    play(w, 30, JUMP);
    expect(w.player.x).toBe(x);
  });
});

describe('slow motion', () => {
  it('only slows the clock down, not the simulation', () => {
    const w = having(SLOW);
    expect(timeScale(w.player)).toBe(0.5);
    expect(timeScale(world().player)).toBe(1);
    // 4 seconds for the person playing = 2 in the simulation
    const from = w.tick;
    until(w, () => !w.player.power);
    const ticks = w.tick - from;
    expect(ticks).toBeGreaterThanOrEqual(116);
    expect(ticks).toBeLessThanOrEqual(121);
  });
});

describe('maps', () => {
  // whoever blinks into a hole without an exit could only start again. Holes with a deadly floor send them back by themselves
  for (const map of MAPS) it(`${map.name} has no closed holes to blink into`, () => {
    const open = map.base.map(row => [...row].map(c => c !== '#')), seen = new Set<string>(), todo = [[map.starts[0]!.col, map.starts[0]!.row]];
    map.base.forEach((row, r) => [...row].forEach((c, col) => { if (c === '~') todo.push([col, r]); }));
    // the air above the picture connects everything that is open at the top
    const rows = open.length, cols = open[0]!.length;
    while (todo.length) {
      const [c, r] = todo.pop() as [number, number], key = `${c},${r}`;
      if (c < 0 || c >= cols || r < -1 || r >= rows || seen.has(key) || (r >= 0 && !open[r]![c])) continue;
      seen.add(key);
      todo.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (open[r]![c]) expect(seen.has(`${c},${r}`), `${c},${r}`).toBe(true);
  });
});
