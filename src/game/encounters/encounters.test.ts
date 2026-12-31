import { describe, expect, it } from 'vitest';
import { PLAYER_H, PLAYER_W, TILE } from '../../core/constants';
import type { InputFrame, Level, Vec, View, World } from '../../core/types';
import { STARTERS } from '../../characters';
import { makePiece } from '../../pieces';
import { createWorld, stepWorld } from '../../sim/world';
import type { GameEvents, Status } from '../api';
import { Encounters, type Options, type Plan } from '.';

const LEVEL: Level = { mapId: 'first-light', seed: 1, difficulty: 0, start: { col: 2, row: 12 }, goal: { col: 28, row: 12 }, pieces: [] };
const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** Lets promises that are done go on. */
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/** Just enough game: a real world, and the player is put where the test wants them. */
class Host {
  level = LEVEL; world!: World; status: Status = 'playing'; mode: 'play' | 'edit' = 'play';
  practising = false; from: World | null = null;
  private heard = new Map<string, ((v: any) => void)[]>();
  over: ((g: any, v: View) => void)[] = [];
  constructor() { this.world = createWorld(this.level); }
  on<K extends keyof GameEvents>(type: K, f: (v: GameEvents[K]) => void) { this.heard.set(type, [...this.heard.get(type) ?? [], f]); return () => {}; }
  overlay(f: (g: any, v: View) => void) { this.over.push(f); return () => {}; }
  tell(type: keyof GameEvents, v: unknown) { this.heard.get(type)?.forEach(f => f(v)); }
  restart() { this.world = createWorld(this.level); this.say('playing'); }
  say(status: Status) { if (status === this.status) return; this.status = status; this.tell('status', status); }
  /** Somebody builds: another version of the level, and nobody is told. `anew`: in another world, which goes on where this one is. */
  swap(level: Level, anew = false) {
    this.level = level;
    if (anew) { const { tick, time, player } = this.world; this.world = Object.assign(createWorld(level), { tick, time, player }); }
  }
  load(level: Level) { this.level = level; this.restart(); this.tell('level', level); }
  /** One tick, with the player held at a place. */
  tick(n = 1, at?: Vec) {
    for (let i = 0; i < n; i++) { stepWorld(this.world, IDLE); if (at) Object.assign(this.world.player, at, { vx: 0, vy: 0 }); this.tell('tick', this.world); }
  }
  end(won: boolean) { this.world.player[won ? 'finished' : 'dead'] = true; this.say(won ? 'won' : 'dead'); }
  draw() {
    const g = { fillStyle: '', fillRect: (x: number, y: number, w: number, h: number) => { if (![x, y, w, h].every(Number.isInteger)) throw new Error(`whole pixels only: ${[x, y, w, h]}`); n++; }, createPattern: () => ({}) };
    let n = 0;
    for (const calm of [true, false]) for (const f of this.over) f(g, { time: 3.3, calm });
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
/** Somebody is there. */
async function meeting(over?: Partial<Options>) {
  const all = setup(over);
  await all.met.meet('bug');
  all.host.tick(1, AWAY);
  expect(all.met.now).toEqual({ who: 'bug', here: true });
  return all;
}

describe('the practice flag', () => {
  it('brings nobody along, and nobody is missed because of it', async () => {
    const { host, met, joined, plan } = await meeting();
    // the flag goes down, and a fall leads back to it
    host.from = host.world; host.end(false);
    host.practising = true; host.restart();
    host.tick(1, SPOT);
    expect(host.draw(), 'nobody to be seen').toBe(0);
    host.end(true);
    expect([joined, plan().missed]).toEqual([[], undefined]);
    // and then for real
    host.from = null; host.practising = false; host.restart();
    host.tick(1, SPOT);
    expect(met.now?.here).toBe(true);
    host.end(true);
    expect(joined).toEqual(['bug']);
  });
});

describe('carrying somebody home', () => {
  it('sleeps on after a fall, and joins at the flag', async () => {
    const { host, met, joined } = await meeting();
    host.tick(1, { x: SPOT.x - PLAYER_W + 2, y: SPOT.y });
    expect(host.draw()).toBeGreaterThan(20);
    host.end(false); host.restart(); host.tick(30, AWAY);
    expect(met.now?.here).toBe(true);
    host.tick(1, SPOT); host.tick(30, AWAY); host.end(true);
    expect(joined).toEqual(['bug']);
  });
  it('needs somebody to pick them up, in this try', async () => {
    const { host, joined, plan } = await meeting();
    host.tick(1, SPOT); host.end(false); host.restart(); host.tick(30, AWAY); host.end(true);
    expect([joined, plan().missed]).toEqual([[], 'bug']);
  });
  it('stays with the player when the level gets easier, and moves on when there is another one', async () => {
    const seen: (Vec | undefined)[] = [], { host, met } = await meeting({ find: async (_, o) => { seen.push(o.keep); return SPOT; } });
    host.end(false);
    host.load({ ...LEVEL, pieces: [makePiece('platform.plain', 1, 10, 10)] });
    await settle(); host.tick(1, AWAY);
    expect(met.now).toEqual({ who: 'bug', here: true });
    host.load({ ...LEVEL, seed: 2 });
    await settle(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(true);
    expect(seen).toEqual([undefined, SPOT, undefined]);
  });
});

describe('building in the middle of a run', () => {
  const OTHER = { x: 320, y: 90 }, built = (n: number): Level => ({ ...LEVEL, pieces: [makePiece('block.single', n, 12, 9 - n)] });
  it('they move over when their place is taken, without a word from the game', async () => {
    let at: Vec = SPOT;
    const { host, met, joined } = await meeting({ find: async () => at });
    at = OTHER;
    host.swap(built(1));
    host.draw(); // nothing ticks while somebody builds, it is only drawn
    await settle();
    expect(met.now).toEqual({ who: 'bug', here: true });
    host.tick(1, SPOT); host.tick(1, AWAY); host.end(true);
    expect(joined, 'nobody is there any more').toEqual([]);
    const second = await meeting({ find: async () => at });
    at = SPOT;
    second.host.swap(built(1), true);
    second.host.tick(1, AWAY); await settle(); second.host.tick(1, SPOT); second.host.end(true);
    expect(second.joined).toEqual(['bug']);
  });
  it('they stay where they are when there is no other place', async () => {
    let at: Vec | null = SPOT;
    const { host, met, joined } = await meeting({ find: async () => at });
    at = null;
    host.swap(built(1)); host.tick(1, AWAY); await settle();
    expect(met.now?.here).toBe(true);
    expect(host.draw()).toBeGreaterThan(20);
    host.tick(1, SPOT); host.end(true);
    expect(joined).toEqual(['bug']);
  });
  it('they climb on top of what is built on them, where one can still get to them, and down again without it', async () => {
    const col = Math.floor((SPOT.x + PLAYER_W / 2) / TILE), row = Math.floor((SPOT.y + PLAYER_H / 2) / TILE), top = { x: SPOT.x, y: row * TILE - PLAYER_H };
    const buried: Level = { ...LEVEL, pieces: [makePiece('block.single', 1, col, row)] };
    for (const [last, spot, other] of [[buried, top, SPOT], [{ ...LEVEL }, SPOT, { ...top, y: top.y - PLAYER_H }]] as const) {
      let at: Vec | null = SPOT;
      const { host, joined } = await meeting({ find: async () => at });
      at = null; // no place can be proven any more
      for (const level of new Set([buried, last])) { host.swap(level); host.draw(); await settle(); }
      host.tick(1, other); host.end(true);
      expect(joined).toEqual([]);
      at = SPOT;
      const again = await meeting({ find: async () => at });
      at = null;
      for (const level of new Set([buried, last])) { again.host.swap(level); again.host.draw(); }
      again.host.tick(1, spot); again.host.end(true);
      expect(again.joined).toEqual(['bug']);
    }
  });
  it('whoever is on the back stays there, also in another world that goes on, and a fall puts them to the new place', async () => {
    for (const anew of [false, true]) {
      let at: Vec = SPOT;
      const { host, joined, plan } = await meeting({ find: async () => at });
      host.tick(20, AWAY); host.tick(1, SPOT); host.tick(5, AWAY);
      at = OTHER;
      host.swap(built(1), anew); host.tick(5, AWAY); await settle();
      host.end(false); host.restart(); host.tick(1, SPOT); host.tick(1, OTHER); host.tick(5, AWAY);
      host.swap(built(2), anew); host.tick(5, AWAY);
      host.end(true);
      expect([joined, plan().missed]).toEqual([['bug'], undefined]);
    }
  });
  it('is still one round, counts like any other, and looks for one place at a time', async () => {
    const asked: Level[] = [], found: ((at: Vec) => void)[] = [];
    const { host, met, joined } = setup({ plan: { wait: 0 }, random: () => 0, find: level => { asked.push(level); return new Promise(done => found.push(done)); } });
    host.load(LEVEL); host.tick(1, AWAY);
    for (const n of [1, 2, 3]) { host.swap(built(n)); host.draw(); host.tick(1, AWAY); }
    expect(asked).toEqual([LEVEL]);
    found[0]!(SPOT); await settle();
    expect(asked, 'only the newest version is worth another look').toEqual([LEVEL, built(3)]);
    found[1]!(OTHER); await settle(); host.tick(1, AWAY);
    expect(met.now).toMatchObject({ here: true });
    host.tick(1, OTHER); host.end(true);
    expect(joined).toHaveLength(1);
  });
});

describe('meeting somebody', () => {
  /** Wins rounds until somebody comes, all of them on one map. */
  async function untilSomebody({ host, met }: ReturnType<typeof setup>, most = 14): Promise<number> {
    for (let round = 1; round <= most; round++) {
      host.load({ ...LEVEL, seed: 100, pieces: [makePiece('platform.plain', round, 10, 10)] });
      await settle(); host.tick(1, AWAY);
      if (met.now?.here) return round;
      host.end(true);
    }
    return Infinity;
  }
  it('happens by itself within the first rounds, and again later', async () => {
    const all = setup();
    expect(await untilSomebody(all)).toBeLessThanOrEqual(6);
    all.host.tick(1, SPOT); all.host.end(false); all.host.restart(); all.host.end(true);
    expect(await untilSomebody(all)).toBeLessThanOrEqual(10);
  });
  it('waits when a map is new, and comes when it has been changed a few times', async () => {
    const all = setup({ plan: { wait: 0 } }), { host, met } = all;
    // one new map after the other: a fall and some help are still the first round
    for (let seed = 1; seed < 6; seed++) {
      host.load({ ...LEVEL, seed }); await settle(); host.tick(1, AWAY);
      host.end(false); host.restart(); host.tick(1, AWAY);
      host.load({ ...LEVEL, seed, pieces: [makePiece('platform.plain', 1, 10, 10)] }); await settle(); host.tick(1, AWAY);
      expect(met.now).toBeNull();
      host.end(true);
    }
    // the same one, again and again: from the fourth round on it is likely enough for this kind of luck
    expect(await untilSomebody(all)).toBe(4);
  });
  it('is over when everybody is here, when it is switched off, and in levels made by hand', async () => {
    expect(await untilSomebody(setup({ has: () => true }))).toBe(Infinity);
    const off = setup(); off.met.on = false;
    expect(await untilSomebody(off)).toBe(Infinity);
    const own = setup({ plan: { wait: 0 }, random: () => 0 });
    own.host.load({ ...LEVEL, pieces: [{ ...makePiece('platform.plain', 1, 10, 10), origin: 'edited' }] });
    await settle(); own.host.tick(1, AWAY);
    expect(own.met.now).toBeNull();
  });
  it('leaves modes alone that switched it off, and goes on where it was afterwards', async () => {
    const { host, met, joined, plan } = await meeting();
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
    expect(met.now).toEqual({ who: 'bug', here: true });
  });
  it('only counts an explanation that somebody could see', async () => {
    const { host, met, plan } = setup();
    await met.meet('bug');
    expect(plan().told).toBeUndefined();
    host.tick(1, AWAY);
    expect(plan().told).toEqual({ carry: 1 });
    host.end(false); host.restart(); host.tick(1, AWAY);
    expect(plan().told).toEqual({ carry: 1 });
  });
  it('gives the next round a chance when there is no place in this one', async () => {
    let at: Vec | null = null;
    const { host, met } = setup({ find: async () => at, plan: { wait: 0 }, random: () => 0 });
    host.load(LEVEL); await settle(); host.tick(1, AWAY);
    expect(met.now).toBeNull();
    host.end(true); at = SPOT;
    host.load({ ...LEVEL, pieces: [makePiece('platform.plain', 1, 10, 10)] }); await settle(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(true);
  });
  it('waits for the next try when the place is found too late, and for the next level when this one is won first', async () => {
    let found: (at: Vec) => void = () => {};
    const { host, met } = setup({ find: () => new Promise(done => { found = done; }), plan: { wait: 0 }, random: () => 0 });
    host.load(LEVEL); host.tick(100, AWAY); found(SPOT); await settle(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(false);
    host.end(false); host.restart(); host.tick(1, AWAY);
    expect(met.now?.here).toBe(true);
    host.load({ ...LEVEL, seed: 5 }); host.tick(100, AWAY); host.end(true);
    expect(met.now?.here, 'not missed: they never came').toBe(false);
  });
  it('never touches the level or the player', async () => {
    const { host } = await meeting(), alone = createWorld(LEVEL), level = JSON.stringify(host.level);
    host.restart();
    for (let i = 0; i < 300; i++) { host.tick(); stepWorld(alone, IDLE); }
    expect(host.world.player).toEqual(alone.player);
    expect(JSON.stringify(host.level)).toBe(level);
  });
  it('says who cannot be met', async () => {
    const { met } = setup({ has: () => true });
    expect(await met.meet()).toMatch(/everybody/i);
    expect(await met.meet('nobody')).toMatch(/nobody/i);
  });
});
