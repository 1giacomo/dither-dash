import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W, STEP, TILE } from '../../core/constants';
import type { Rot } from '../../core/types';
import { TUNING } from '../../motion/tuning';
import { cloneWorld, stepWorld } from '../../sim/world';
import { HAZARDS } from '.';
import { area, deadlyParts, extremes, floorAt, hazard, IDLE, longest, park, play, solidParts, stage, stand, ticks, wait, watch } from './test-stage';

const ROTS: Rot[] = [0, 1, 2, 3];
/** The way a piece points. */
const DIRECTION = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

describe('every hazard', () => {
  it('has a fair price', () => {
    for (const def of HAZARDS) {
      expect(def.type).toMatch(/^hazard\.[a-z]+$/);
      expect(def.role).toBe('hazard');
      expect(def.danger).toBeGreaterThanOrEqual(0.2);
      expect(def.danger).toBeLessThanOrEqual(1);
    }
  });

  for (const def of HAZARDS) describe(def.type, () => {
    it('stays within reach at every setting and size', () => {
      for (const setup of extremes(def)) {
        const w = stage(def.type, setup), reach = def.reach(hazard(w).piece);
        for (let i = 0; i < 600; i++) {
          stepWorld(w, IDLE); park(w);
          for (const c of def.colliders(hazard(w))) {
            const inside = c.x >= reach.x - 0.01 && c.y >= reach.y - 0.01
              && c.x + c.w <= reach.x + reach.w + 0.01 && c.y + c.h <= reach.y + reach.h + 0.01;
            if (!inside || c.w <= 0 || c.h <= 0) expect.fail(`${JSON.stringify(setup)} at tick ${i}: ${JSON.stringify(c)} leaves ${JSON.stringify(reach)}`);
          }
        }
      }
    });
    it('gives its parts different numbers, and solid ones their true speed', () => {
      for (const setup of extremes(def)) {
        const w = stage(def.type, setup);
        let before = new Map(solidParts(w).map(c => [c.part, c]));
        for (let i = 0; i < 400; i++) {
          stepWorld(w, IDLE); park(w);
          const all = def.colliders(hazard(w));
          expect(new Set(all.map(c => c.part)).size).toBe(all.length);
          for (const c of solidParts(w)) {
            const old = before.get(c.part)!;
            expect(c.x - old.x).toBeCloseTo(c.vx * STEP, 6);
            expect(c.y - old.y).toBeCloseTo(c.vy * STEP, 6);
          }
          before = new Map(solidParts(w).map(c => [c.part, c]));
        }
      }
    });
    it('works without any settings, and the same from a copy', () => {
      const a = stage(def.type), b = stage(def.type);
      hazard(b).piece.params = {};
      wait(a, 1.3); wait(b, 1.3);
      const copy = cloneWorld(a);
      wait(a, 2); wait(b, 2); wait(copy, 2);
      expect(def.colliders(hazard(b))).toEqual(def.colliders(hazard(a)));
      expect(def.colliders(hazard(copy))).toEqual(def.colliders(hazard(a)));
    });
  });
});

describe('timed hazards leave time to walk through', () => {
  const crossing = (deep: number) => (deep + PLAYER_W) / TUNING.walk;
  // where a player would cross, and how deep the danger is there
  const cases: [string, number, number, number][] = [
    ['hazard.popspikes', TILE, TILE - PLAYER_H / 2, 2 * TILE],
    ['hazard.flame', TILE / 2, TILE - PLAYER_H / 2, TILE],
    ['hazard.laser', TILE / 2, -2 * TILE, TILE],
    ['hazard.turret', TILE / 2, -3 * TILE, TILE],
    ['hazard.leaper', TILE / 2, -TILE, TILE],
    ['hazard.crusher', TILE, 5 * TILE - PLAYER_H / 2, 2 * TILE],
  ];
  for (const [type, dx, dy, deep] of cases) it(type, () => {
    for (const setup of [{}, ...hazardSettings(type)]) {
      const w = stage(type, { params: setup }), r = area(w);
      const seen = watch(w, r.x + dx, r.y + dy, 20);
      if (seen.includes(true)) expect(longest(seen, false), JSON.stringify(setup)).toBeGreaterThan(crossing(deep));
      else expect(setup, 'only a shorter range may miss').not.toEqual({});
    }
  });
  const hazardSettings = (type: string) => HAZARDS.find(h => h.type === type)!.params!
    .flatMap(s => [{ [s.key]: s.min }, { [s.key]: s.max }]);
});

describe('a player can get past, with the right timing', () => {
  // how far the ground is below the piece's own tiles, and how it is turned
  const lanes: Record<string, { drop: number; rot?: Rot; params?: Record<string, number> }> = {
    'hazard.turret': { drop: 0, rot: 3 },
    'hazard.laser': { drop: 3 * TILE, rot: 2, params: { range: 3 } },
    'hazard.crusher': { drop: 3 * TILE },
    'hazard.pendulum': { drop: 60 },
    'hazard.sawarm': { drop: 44 },
  };
  /** Wait, then go right, and jump once at some distance. */
  const passes = (type: string): boolean => {
    const { drop, ...setup } = lanes[type] ?? { drop: 0 };
    const start = stage(type, setup), r = area(start), floor = r.y + r.h + drop;
    floorAt(start, floor);
    const from = r.x - 100, to = r.x + r.w + 60;
    stand(start, from, floor);
    for (let delay = 0; delay < 4; delay += 0.2) {
      play(start, 0.2);
      if (start.player.dead) return false; // must be safe to wait at a distance
      for (const run of [false, true]) for (const jumpAt of [null, 4, 14, 24, 34, 44]) {
        const w = cloneWorld(start), p = w.player;
        for (let i = 0; i < 240 && !p.dead && p.x < to; i++) {
          stepWorld(w, { ...IDLE, right: true, run, jump: jumpAt !== null && p.x + PLAYER_W > r.x - jumpAt });
        }
        if (!p.dead && p.x >= to) return true;
      }
    }
    return false;
  };
  for (const def of HAZARDS) {
    // its darts come to the one who waits: that lane needs a second jump
    if (def.type !== 'hazard.turret') it(def.type, () => expect(passes(def.type)).toBe(true));
  }
  it('hazard.turret: a dart can be jumped over', () => {
    const w = stage('hazard.turret', { rot: 3 }), r = area(w), floor = r.y + r.h, results = new Set<boolean>();
    floorAt(w, floor);
    for (let early = 0; early < 1.6; early += 0.1) {
      const run = cloneWorld(w);
      wait(run, 2 + early);
      stand(run, r.x - 60, floor);
      play(run, 1.2, { jump: true });
      results.add(run.player.dead);
    }
    expect(results).toEqual(new Set([true, false]));
  });
});

describe('spikes', () => {
  for (const rot of ROTS) it(`rotation ${rot} kills at the points, not beside them`, () => {
    const w = stage('hazard.spikes', { rot }), r = area(w), [dx, dy] = DIRECTION[rot]!;
    const cx = r.x + 8, cy = r.y + 8, half = dx ? PLAYER_W / 2 : PLAYER_H / 2;
    expect(watch(w, cx, cy, 0.1)).not.toContain(false);
    // touching only the drawn tips is forgiven
    const tips = -8 + 7.5 + half;
    expect(watch(w, cx + dx * tips, cy + dy * tips, 0.1)).not.toContain(true);
  });
  it('get wider with the piece', () => {
    const w = stage('hazard.spikes', { cols: 4 }), r = area(w);
    expect(watch(w, r.x + 60, r.y + 8, 0.05)).not.toContain(false);
  });
});

describe('pop-up spikes', () => {
  it('kill only while they are out', () => {
    const w = stage('hazard.popspikes', { params: { rest: 1, out: 1 } }), r = area(w);
    const seen = watch(w, r.x + 16, r.y + 9, 2.71);
    expect(seen.indexOf(true) * STEP).toBeGreaterThan(1.45);
    expect(seen.indexOf(true) * STEP).toBeLessThan(1.6);
    expect(longest(seen, true)).toBeGreaterThan(0.95);
    expect(seen.at(-1)).toBe(false);
  });
  it('can start later in their round', () => {
    const w = stage('hazard.popspikes', { params: { rest: 1, out: 1, phase: 0.75 } }), r = area(w);
    expect(watch(w, r.x + 16, r.y + 9, 0.1)).not.toContain(false);
  });
});

describe('blades and balls', () => {
  it('are round: the corner of the box is safe, the middle is not', () => {
    for (const type of ['hazard.spikeball', 'hazard.saw']) {
      const w = stage(type), r = area(w), c = deadlyParts(w)[0]!;
      expect(c.round).toBe(true);
      expect(watch(w, r.x + r.w / 2, r.y + r.h / 2, 0.05)).not.toContain(false);
      expect(watch(w, c.x - PLAYER_W / 2 + 1, c.y - PLAYER_H / 2 + 1, 0.05)).not.toContain(true);
    }
  });
  it('the saw on a track visits both ends and kills on the way', () => {
    for (const rot of [0, 1] as Rot[]) {
      const w = stage('hazard.sawtrack', { rot }), r = area(w), long = rot ? 'y' : 'x', size = rot ? 'h' : 'w';
      const at: number[] = [];
      for (let i = 0; i < ticks(6); i++) { const c = deadlyParts(w)[0]!; at.push(c[long] + c[size] / 2); wait(w, STEP); }
      expect(Math.min(...at)).toBeCloseTo(r[long] + 12, 0);
      expect(Math.max(...at)).toBeCloseTo(r[long] + 80 - 12, 0);
      const seen = watch(stage('hazard.sawtrack', { rot }), r.x + r.w / 2, r.y + r.h / 2, 6);
      expect(seen).toContain(true);
      expect(longest(seen, false)).toBeGreaterThan(0.4);
    }
  });
  it('the saw on an arm keeps its distance, and its hub is harmless', () => {
    const w = stage('hazard.sawarm', { params: { arm: 3, blades: 2 } }), r = area(w);
    for (let i = 0; i < 200; i++) {
      wait(w, STEP);
      const parts = deadlyParts(w);
      expect(parts).toHaveLength(2);
      for (const c of parts) expect(Math.hypot(c.x + c.w / 2 - r.x - 8, c.y + c.h / 2 - r.y - 8)).toBeCloseTo(48, 5);
    }
    expect(watch(w, r.x + 8, r.y + 8, 4)).not.toContain(true);
    expect(watch(w, r.x + 8 + 48, r.y + 8, 4)).toContain(true);
  });
  it('the arm can turn the other way', () => {
    const y = (reverse: number) => { const w = stage('hazard.sawarm', { params: { reverse } }); wait(w, 0.2); return deadlyParts(w)[0]!.y; };
    expect(y(0)).toBeGreaterThan(y(1));
  });
  it('the pendulum sweeps from side to side and never touches its pivot', () => {
    const w = stage('hazard.pendulum'), r = area(w), sides = new Set<number>();
    for (let i = 0; i < ticks(3); i++) {
      wait(w, STEP);
      const c = deadlyParts(w)[0]!;
      if (Math.abs(c.x + 6 - r.x - 8) > 40) sides.add(Math.sign(c.x + 6 - r.x - 8));
    }
    expect(sides.size).toBe(2);
    expect(watch(w, r.x + 8, r.y + 4 + 3.5 * TILE + 6, 3)).toContain(true);
    expect(watch(w, r.x + 8, r.y + 8, 3)).not.toContain(true);
  });
});

describe('turret', () => {
  for (const rot of ROTS) it(`rotation ${rot} shoots along its line and no further than its range`, () => {
    const setup = { rot, params: { range: 5 } }, r = area(stage('hazard.turret', setup)), [dx, dy] = DIRECTION[rot]!;
    const at = (tiles: number) => watch(stage('hazard.turret', setup), r.x + 8 + dx * tiles * TILE, r.y + 8 + dy * tiles * TILE, 6);
    expect(at(3)).toContain(true);
    expect(at(3)).toContain(false);
    expect(at(7)).not.toContain(true);
    expect(at(-2)).not.toContain(true);
  });
  it('fires at a steady rhythm, and every dart keeps its number', () => {
    const w = stage('hazard.turret', { rot: 1, params: { every: 1, speed: 4, range: 12 } }), flights = new Map<number, number>();
    let shots = 0;
    for (let i = 0; i < ticks(10); i++) {
      wait(w, STEP);
      const now = new Map(deadlyParts(w).map(c => [c.part, c.x + c.w]));
      for (const [part, tip] of now) {
        const before = flights.get(part);
        if (before === undefined || tip < before) shots++;
        else expect(tip - before).toBeCloseTo(4 * TILE * STEP, 5);
      }
      flights.clear();
      now.forEach((tip, part) => flights.set(part, tip));
    }
    // three are already in the air when the level starts
    expect(shots).toBe(13);
  });
  it('never sticks out of its own block', () => {
    const w = stage('hazard.turret', { rot: 1 }), r = area(w);
    for (let i = 0; i < ticks(4); i++) { wait(w, STEP); for (const c of deadlyParts(w)) expect(c.x).toBeGreaterThanOrEqual(r.x + TILE); }
  });
  it('is a block to stand on', () => {
    const w = stage('hazard.turret', { rot: 1 }), r = area(w);
    stand(w, r.x + 8, r.y);
    play(w, 4);
    expect(w.player.dead).toBe(false);
    expect(w.player.grounded).toBe(true);
  });
});

describe('laser', () => {
  it('is off, aims without hurting, then burns', () => {
    const w = stage('hazard.laser', { rot: 1, params: { off: 1, on: 1, range: 4 } }), r = area(w);
    const seen = watch(w, r.x + 40, r.y + 8, 2.6);
    expect(seen.slice(0, ticks(1.55))).not.toContain(true);
    expect(seen.slice(ticks(1.65), ticks(2.55))).not.toContain(false);
  });
  it('ends where its range ends', () => {
    const w = stage('hazard.laser', { rot: 3, params: { range: 4 } }), r = area(w);
    expect(watch(w, r.x - 4 * TILE - 8, r.y + 8, 3)).not.toContain(true);
    expect(watch(w, r.x - 4 * TILE + 4, r.y + 8, 3)).toContain(true);
  });
});

describe('burner', () => {
  it('burns in bursts as high as its range', () => {
    const w = stage('hazard.flame', { params: { range: 2, rest: 1, burn: 1 } }), r = area(w);
    const seen = watch(w, r.x + 8, r.y - 16, 2.9);
    expect(seen.slice(0, ticks(1.5))).not.toContain(true);
    expect(longest(seen, true)).toBeGreaterThan(0.95);
    expect(seen.at(-1)).toBe(false);
    expect(watch(w, r.x + 8, r.y - 48, 3)).not.toContain(true);
  });
});

describe('leaping ember', () => {
  it('leaps to its height, falls back, and rests in its bowl', () => {
    const w = stage('hazard.leaper', { params: { range: 3 } }), r = area(w), tops: number[] = [];
    let resting = 0;
    for (let i = 0; i < ticks(5); i++) {
      wait(w, STEP);
      const c = deadlyParts(w)[0];
      if (c) tops.push(c.y); else resting++;
    }
    expect(Math.min(...tops)).toBeCloseTo(r.y - 48 + 1.5, 0);
    expect(resting * STEP).toBeGreaterThan(1.5);
  });
});

describe('crusher', () => {
  const under = (range = 3, rise = 2) => {
    const w = stage('hazard.crusher', { params: { range, rise } }), r = area(w), floor = r.y + r.h + range * TILE;
    floorAt(w, floor);
    return { w, r, floor };
  };
  it('kills whoever stands underneath, but only when it falls', () => {
    const { w, r, floor } = under();
    stand(w, r.x + 16, floor);
    play(w, 1.45);
    expect(w.player.dead).toBe(false);
    const events = play(w, 0.4);
    expect(events).toContainEqual(expect.objectContaining({ type: 'die', cause: 'hazard' }));
  });
  it('kills even at the highest speed, and also a jumping player', () => {
    for (const jump of [false, true]) {
      const { w, r, floor } = under(10);
      stand(w, r.x + 16, floor);
      const events = [...play(w, 1.7), ...play(w, 0.6, { jump })];
      expect(events).toContainEqual(expect.objectContaining({ type: 'die', cause: 'hazard' }));
    }
  });
  it('is harmless beside it, and underneath while it rises', () => {
    const { w, r, floor } = under(3, 1);
    stand(w, r.x - PLAYER_W / 2 - 0.5, floor);
    play(w, 2.2);
    expect(w.player.dead).toBe(false);
    wait(w, 2.2); // up again for more than two tiles
    stand(w, r.x + 16, floor);
    play(w, 1);
    expect(w.player.dead).toBe(false);
  });
  it('carries a rider down and up again', () => {
    const { w, r } = under();
    stand(w, r.x + 16, r.y);
    let lowest = 0;
    for (let i = 0; i < ticks(5); i++) {
      play(w, STEP);
      expect(w.player.y + PLAYER_H).toBeCloseTo(solidParts(w)[0]!.y, 0);
      lowest = Math.max(lowest, w.player.y);
    }
    expect(w.player.dead).toBe(false);
    expect(lowest).toBeGreaterThan(r.y + 2 * TILE);
  });
});

describe('flip block', () => {
  it('can be stood on, then turns its spikes up', () => {
    const w = stage('hazard.flipblock', { params: { safe: 1.5, spiked: 1 } }), r = area(w);
    stand(w, r.x + 16, r.y);
    play(w, 2);
    expect(w.player.dead).toBe(false);
    expect(w.player.grounded).toBe(true);
    play(w, 0.4);
    expect(w.player.dead).toBe(true);
  });
  it('is safe to land on again after it turned back', () => {
    const w = stage('hazard.flipblock', { params: { safe: 1.5, spiked: 1 } }), r = area(w);
    wait(w, 1.5 + 0.6 + 0.24 + 1 + 0.24 + 0.05);
    stand(w, r.x + 16, r.y);
    play(w, 1.5);
    expect(w.player.dead).toBe(false);
  });
  it('has its spikes underneath while the top is safe', () => {
    const w = stage('hazard.flipblock'), r = area(w);
    expect(watch(w, r.x + 16, r.y + r.h + PLAYER_H / 2 - 3, 0.1)).not.toContain(false);
    wait(w, 2.8); // spikes up now
    expect(watch(w, r.x + 16, r.y + r.h + PLAYER_H / 2 + 0.5, 0.1)).not.toContain(true);
  });
});

describe('trap block', () => {
  it('waits until somebody steps on it', () => {
    const w = stage('hazard.trapblock'), r = area(w);
    wait(w, 5);
    expect(deadlyParts(w)).toHaveLength(0);
    stand(w, r.x + 16, r.y);
    play(w, 0.55);
    expect(w.player.dead).toBe(false);
    play(w, 0.2);
    expect(w.player.dead).toBe(true);
  });
  it('lets a player go who leaves at once, and gets ready again', () => {
    const w = stage('hazard.trapblock'), r = area(w);
    floorAt(w, r.y + r.h);
    stand(w, r.x + 16, r.y);
    play(w, 0.1);
    play(w, 0.45, { right: true });
    expect(w.player.x).toBeGreaterThan(r.x + r.w);
    play(w, 0.5);
    expect(deadlyParts(w)).toHaveLength(1);
    expect(w.player.dead).toBe(false);
    play(w, 1);
    expect(deadlyParts(w)).toHaveLength(0);
    expect(hazard(w).state.since).toBe(-1);
  });
});
