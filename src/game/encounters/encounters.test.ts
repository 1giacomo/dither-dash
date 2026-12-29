import { describe, expect, it } from 'vitest';
import { HEIGHT, PLAYER_H, PLAYER_W, WIDTH } from '../../core/constants';
import type { InputFrame, Level, Vec, View, World } from '../../core/types';
import { STARTERS } from '../../characters';
import { makePiece } from '../../pieces';
import { createWorld, stepWorld } from '../../sim/world';
import type { GameEvents, Status } from '../api';
import { Encounters, WAYS, type Options, type Plan, type Way } from '.';
import { LANDS, Package } from './package';
import { clearing, Stranger } from './stranger';

const LEVEL: Level = { mapId: 'first-light', seed: 1, difficulty: 0, start: { col: 2, row: 12 }, goal: { col: 28, row: 12 }, pieces: [] };
const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** Lets promises that are done go on. */
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/** Just enough game: a real world, and the player is put where the test wants them. */
class Host {
  level = LEVEL; world!: World; status: Status = 'playing'; mode: 'play' | 'edit' = 'play';
  practising = false; from: World | null = null;
  private heard = new Map<string, ((v: any) => void)[]>();
  under: ((g: any, v: View) => void)[] = []; over: ((g: any, v: View) => void)[] = [];
  constructor() { this.world = createWorld(this.level); }
  on<K extends keyof GameEvents>(type: K, f: (v: GameEvents[K]) => void) { this.heard.set(type, [...this.heard.get(type) ?? [], f]); return () => {}; }
  underlay(f: (g: any, v: View) => void) { this.under.push(f); return () => {}; }
  overlay(f: (g: any, v: View) => void) { this.over.push(f); return () => {}; }
  tell(type: keyof GameEvents, v: unknown) { this.heard.get(type)?.forEach(f => f(v)); }
  restart() { this.world = createWorld(this.level); this.say('playing'); }
  say(status: Status) { if (status === this.status) return; this.status = status; this.tell('status', status); }
  load(level: Level) { this.level = level; this.restart(); this.tell('level', level); }
  /** One tick, with the player held at a place. */
  tick(n = 1, at?: Vec) {
    for (let i = 0; i < n; i++) { stepWorld(this.world, IDLE); if (at) Object.assign(this.world.player, at, { vx: 0, vy: 0 }); this.tell('tick', this.world); }
  }
  end(won: boolean) { this.world.player[won ? 'finished' : 'dead'] = true; this.say(won ? 'won' : 'dead'); }
  draw() {
    const g = { fillStyle: '', fillRect: (x: number, y: number, w: number, h: number) => { if (![x, y, w, h].every(Number.isInteger)) throw new Error(`whole pixels only: ${[x, y, w, h]}`); n++; }, createPattern: () => ({}) };
    let n = 0;
    for (const calm of [true, false]) for (const f of [...this.under, ...this.over]) f(g, { time: 3.3, calm });
    return n;
  }
}
const SPOT = { x: 200, y: 150 }, AWAY = { x: 40, y: 100 };
function setup(over: Partial<Options> = {}) {
  const host = new Host(), joined: string[] = [];
  let plan: Plan = {};
  const met = new Encounters(host as never, {
    has: id => joined.includes(id) || STARTERS.some(s => s.id === id), onJoin: who => joined.push(who.id),
    find: async () => SPOT, keep: p => { plan = p; }, random: () => 0.5, ...over,
  });
  return { host, met, joined, plan: () => plan };
}
/** Somebody is there, in this way. */
async function meeting(way: Way, over?: Partial<Options>) {
  const all = setup(over);
  await all.met.meet(way, 'bug');
  all.host.tick(1, AWAY);
  expect(all.met.now).toEqual({ way, who: 'bug', here: true });
  return all;
}

describe('the package', () => {
  it('comes down to its place and stays there', () => {
    const p = new Package({ who: STARTERS[0]!, place: SPOT, explain: true });
    expect(p.box(0).y).toBeLessThan(0);
    for (let t = 1; t <= LANDS; t++) {
      expect(p.box(t).y).toBeGreaterThanOrEqual(p.box(t - 1).y);
      expect(Math.abs(p.box(t).x - SPOT.x)).toBeLessThan(14);
    }
    expect(p.box(LANDS + 500)).toEqual(p.box(LANDS));
    expect(p.box(LANDS).y + p.box(LANDS).h).toBe(SPOT.y + PLAYER_H);
  });
  it('joins when caught and brought to the flag', async () => {
    const { host, met, joined, plan } = await meeting('package');
    host.tick(LANDS, AWAY); host.tick(1, SPOT); host.tick(5, AWAY);
    expect(host.draw()).toBeGreaterThan(20);
    host.end(true);
    expect(joined).toEqual(['bug']);
    expect(met.now).toBeNull();
    expect(plan()).toMatchObject({ way: 'package' });
    expect(host.draw(), 'they dance').toBeGreaterThan(20);
  });
  it('is gone after a fall, caught or not, but not when it had not come yet', async () => {
    for (const caught of [true, false]) {
      const { host, met, joined, plan } = await meeting('package');
      host.tick(LANDS, AWAY); if (caught) host.tick(1, SPOT);
      host.end(false);
      expect(met.now).toBeNull();
      expect(plan().missed).toBe('bug');
      host.restart(); host.tick(LANDS, SPOT); host.end(true);
      expect(joined).toEqual([]);
    }
    const { host, met } = await meeting('package');
    host.tick(5, AWAY); host.end(false); host.restart(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(true);
  });
  it('is missed by whoever wins without it', async () => {
    const { host, joined, plan } = await meeting('package');
    host.tick(LANDS, AWAY); host.end(true);
    expect([joined, plan().missed]).toEqual([[], 'bug']);
  });
});

describe('the practice flag', () => {
  it('brings nobody along, and nobody is missed because of it', async () => {
    for (const way of WAYS) {
      const { host, met, joined, plan } = await meeting(way);
      host.tick(LANDS, AWAY);
      // the flag goes down, and a fall leads back to it
      host.from = host.world; host.end(false);
      host.practising = true; host.restart();
      const nobody = host.draw();
      host.tick(LANDS, AWAY); host.tick(1, SPOT);
      expect(host.draw(), 'nobody to be seen').toBe(nobody);
      host.end(true);
      expect([joined, plan().missed], way).toEqual([[], undefined]);
      // and then for real
      host.from = null; host.practising = false; host.restart();
      host.tick(LANDS, AWAY); host.tick(1, SPOT);
      expect(met.now?.here, way).toBe(true);
      host.end(true);
      expect(joined, way).toEqual(['bug']);
    }
  });
});

describe('somebody in the background', () => {
  it('runs across the whole picture, with breaks, in time for a good run', () => {
    for (const goal of [28, 0]) {
      const s = new Stranger({ who: STARTERS[0]!, level: { ...LEVEL, goal: { col: goal, row: 12 } }, seconds: 6, explain: false });
      const xs = Array.from({ length: s.leaves + 1 }, (_, t) => s.at(t));
      const [first, last] = [xs[0]!.x, xs[s.leaves]!.x];
      expect(Math.min(first, last)).toBeLessThan(-15);
      expect(Math.max(first, last)).toBeGreaterThan(WIDTH + 15);
      expect(last > first).toBe(goal === 28);
      expect(xs.some(a => !a.running)).toBe(true);
      expect(s.leaves / 60).toBeGreaterThan(12);
      expect(Math.max(...xs.slice(1).map((a, i) => Math.abs(a.x - xs[i]!.x)))).toBeLessThan(4);
    }
    expect(clearing(LEVEL)).toBeLessThan(HEIGHT);
  });
  it('joins when the player wins while they are in sight', async () => {
    const { host, joined } = await meeting('stranger');
    host.tick(300, AWAY);
    expect(host.draw()).toBeGreaterThan(20);
    host.end(true);
    expect(joined).toEqual(['bug']);
  });
  it('is gone after leaving the picture, and after a fall', async () => {
    const late = await meeting('stranger');
    late.host.tick(60 * 20, AWAY);
    expect(late.met.now).toBeNull();
    late.host.end(true);
    expect(late.joined).toEqual([]);
    const fell = await meeting('stranger');
    fell.host.tick(200, AWAY); fell.host.end(false);
    expect(fell.met.now).toBeNull();
  });
});

describe('carrying somebody home', () => {
  it('sleeps on after a fall, and joins at the flag', async () => {
    const { host, met, joined } = await meeting('carry');
    host.tick(1, { x: SPOT.x - PLAYER_W + 2, y: SPOT.y });
    expect(host.draw()).toBeGreaterThan(20);
    host.end(false); host.restart(); host.tick(30, AWAY);
    expect(met.now?.here).toBe(true);
    host.tick(1, SPOT); host.tick(30, AWAY); host.end(true);
    expect(joined).toEqual(['bug']);
  });
  it('needs somebody to pick them up, in this try', async () => {
    const { host, joined } = await meeting('carry');
    host.tick(1, SPOT); host.end(false); host.restart(); host.tick(30, AWAY); host.end(true);
    expect(joined).toEqual([]);
  });
  it('stays with the player when the level gets easier, and moves on when there is another one', async () => {
    const seen: (Vec | undefined)[] = [], { host, met } = await meeting('carry', { find: async (_, o) => { seen.push(o.keep); return SPOT; } });
    host.end(false);
    host.load({ ...LEVEL, pieces: [makePiece('platform.plain', 1, 10, 10)] });
    await settle(); host.tick(1, AWAY);
    expect(met.now).toEqual({ way: 'carry', who: 'bug', here: true });
    host.load({ ...LEVEL, seed: 2 });
    await settle(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(true);
    expect(seen).toEqual([undefined, SPOT, undefined]);
  });
});

describe('meeting somebody', () => {
  /** Wins rounds until somebody comes. */
  async function untilSomebody({ host, met }: ReturnType<typeof setup>, most = 12): Promise<number> {
    for (let round = 1; round <= most; round++) {
      host.load({ ...LEVEL, seed: 100 + round });
      await settle(); host.tick(1, AWAY);
      if (met.now?.here) return round;
      host.end(true);
    }
    return Infinity;
  }
  it('happens by itself within ten rounds, and again later', async () => {
    const all = setup();
    expect(await untilSomebody(all)).toBeLessThanOrEqual(6);
    all.host.tick(1, SPOT); all.host.end(false); all.host.restart(); all.host.end(true);
    expect(await untilSomebody(all)).toBeLessThanOrEqual(10);
  });
  it('is over when everybody is here, when it is switched off, and in levels made by hand', async () => {
    expect(await untilSomebody(setup({ has: () => true }))).toBe(Infinity);
    const off = setup(); off.met.on = false;
    expect(await untilSomebody(off)).toBe(Infinity);
    const own = setup({ plan: { wait: 0 } });
    own.host.load({ ...LEVEL, pieces: [{ ...makePiece('platform.plain', 1, 10, 10), origin: 'edited' }] });
    await settle(); own.host.tick(1, AWAY);
    expect(own.met.now).toBeNull();
  });
  it('leaves modes alone that switched it off, and goes on where it was afterwards', async () => {
    const { host, met, joined, plan } = await meeting('carry');
    met.on = false;
    const before = plan();
    expect(met.now).toMatchObject({ here: false });
    host.tick(30, SPOT); host.end(true);
    host.load({ ...LEVEL, seed: 9 }); host.tick(30, SPOT); host.end(true);
    expect([joined, plan(), host.draw()]).toEqual([[], before, 0]);
    met.on = true;
    host.load({ ...LEVEL, seed: 10 });
    await settle();
    host.tick(1, AWAY);
    expect(met.now).toEqual({ way: 'carry', who: 'bug', here: true });
  });
  it('only counts an explanation that somebody could see', async () => {
    const { host, met, plan } = setup();
    await met.meet('carry', 'bug');
    expect(plan().told).toBeUndefined();
    host.tick(1, AWAY);
    expect(plan().told).toEqual({ carry: 1 });
    host.end(false); host.restart(); host.tick(1, AWAY);
    expect(plan().told).toEqual({ carry: 1 });
  });
  it('comes another way when there is no place in the level', async () => {
    const all = setup({ find: async () => null, plan: { wait: 0, way: 'stranger' } });
    all.host.load(LEVEL); await settle(); all.host.tick(1, AWAY);
    expect(all.met.now).toMatchObject({ way: 'stranger', here: true });
  });
  it('waits for the next try when the place is found too late, and for the next level when this one is won first', async () => {
    let found: (at: Vec) => void = () => {};
    const { host, met } = setup({ find: () => new Promise(done => { found = done; }), plan: { wait: 0, way: 'stranger' } });
    host.load(LEVEL); host.tick(100, AWAY); found(SPOT); await settle(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(false);
    host.end(false); host.restart(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(true);
    host.load({ ...LEVEL, seed: 5 }); host.tick(100, AWAY); host.end(true);
    expect(met.now?.here, 'not missed: they never came').toBe(false);
  });
  it('never touches the level or the player', async () => {
    for (const way of ['package', 'stranger', 'carry'] as const) {
      const { host } = await meeting(way), alone = createWorld(LEVEL), level = JSON.stringify(host.level);
      host.restart();
      for (let i = 0; i < 300; i++) { host.tick(); stepWorld(alone, IDLE); }
      expect(host.world.player).toEqual(alone.player);
      expect(JSON.stringify(host.level)).toBe(level);
    }
  });
  it('says who cannot be met', async () => {
    const { met } = setup({ has: () => true });
    expect(await met.meet('package')).toMatch(/everybody/i);
    expect(await met.meet('package', 'nobody')).toMatch(/nobody/i);
  });
});
