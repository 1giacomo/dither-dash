import { PLAYER_W, TILE } from '../core/constants';
import { standIn } from '../core/geometry';
import type { Level, SimEvent, Vec, World } from '../core/types';
import { cloneWorld } from '../sim/world';
import type { Game } from './game';
import { HERE, momentOf } from './practice';

/** So many falls behind the same place bring the flag, and two places this close together are the same one. */
export const FALLS = 3, SAME = 4 * TILE;
/** Closer to the start than this, a flag saves nobody anything. */
export const AWAY = 6 * TILE;
/** Ticks between two moments that are remembered, and how many of them. */
const EVERY = 12, MOST = 80;
/** Seconds before a fall that are too late already: they were on their way into it. */
const LATE = 0.35;
/** How many of the last moments are looked at, how many of them somebody has to get on from, and how far apart those are, in s. */
const LOOKS = 20, TRIES = 3, APART = 0.8;

/** `world` only once it may be needed. */
interface Stand extends Vec { time: number; tick: number; world: World | null }

export interface StumblesOptions {
  /** Is this a level where falls count? */
  counts(): boolean;
  /** From which of these ticks can one still get to the goal? See generator/onward.ts. */
  onward(level: Level, tape: number[], ticks: number[]): Promise<number | null>;
  say(text: string, more: string): void;
  /** The flag has just come, and this is where. */
  onFlag(at: Vec): void;
}

/**
 * Whoever keeps falling behind the same place finds the practice flag there. The
 * game puts it at the last safe spot they stood on, and only where there is a way
 * on to the goal. They begin there until they have made it once. Then it is gone,
 * and the next try begins at the start and counts. Whoever takes it away themself
 * is not given another one on this level.
 */
export class Stumbles {
  /** Where they stood in this try, every now and then. */
  private stands: Stand[] = [];
  /** Where they stood last, before each fall on this level. */
  private falls: Vec[] = [];
  private level: Level | null = null;
  /** They have got one, and it was not seen through yet. */
  private gave = false;
  private no = false;
  /** Of the question that is still open. 0 = there is none. */
  private asked = 0;
  private turn = 0;

  constructor(private game: Pick<Game, 'on' | 'level' | 'world' | 'status' | 'from' | 'given' | 'practising' | 'tape'>, private o: StumblesOptions) {
    const anew = () => { this.level = null; this.gave = this.no = false; this.forget(); };
    game.on('level', anew);
    game.on('mode', anew);
    game.on('tick', world => this.remember(world));
    game.on('sim', (events: SimEvent[]) => { for (const e of events) { if (e.type === 'die') this.fell(); if (e.type === 'finish') this.made(); } });
  }
  private forget(): void { this.stands = []; this.falls = []; this.asked = 0; }

  /** They are at the flag the game has put down, and could say no to it. */
  get here(): boolean {
    const { from, given, practising, status, world: { player } } = this.game;
    return !!from && given && practising && status === 'playing' && Math.hypot(from.player.x - player.x, from.player.y - player.y) <= HERE;
  }

  private remember(world: World): void {
    const { player: { x, y, grounded, dead }, time, tick } = world, last = this.stands.at(-1);
    if (last && tick < last.tick) this.stands = []; // another try
    if (!grounded || dead || tick % EVERY) return;
    // a copy of everything is only worth it when the next fall may be the one
    this.stands.push({ x, y, time, tick, world: this.falls.length >= FALLS - 1 ? cloneWorld(world) : null });
    if (this.stands.length > MOST) this.stands.shift();
  }

  private fell(): void {
    const { game } = this, { level, world: { time }, tape } = game;
    // help has come, or they have built something: it is not the same place any more
    if (level !== this.level) { this.level = level; this.falls = []; this.asked = 0; }
    if (this.gave && !game.given) { this.gave = false; this.no = true; }
    if (this.no || game.from || !this.o.counts()) return;
    const before = this.stands.filter(s => s.time <= time - LATE).reverse(), last = before[0];
    if (!last) return;
    const far = (a: Vec) => Math.hypot(a.x - last.x, a.y - last.y), start = standIn(level.start);
    this.falls.push({ x: last.x, y: last.y });
    if (this.asked || !tape || this.falls.filter(f => far(f) <= SAME).length < FALLS) return;
    const safe: World[] = [];
    for (const { world, x, y, time: then } of before.slice(0, LOOKS)) {
      if (safe.length === TRIES || Math.hypot(x - start.x, y - start.y) < AWAY) break;
      if (!world || (safe.length && then > safe.at(-1)!.time - APART)) continue;
      const moment = momentOf(world);
      if (moment) safe.push(moment);
    }
    if (safe.length) void this.give(level, tape, safe);
  }
  private async give(level: Level, tape: number[], safe: World[]): Promise<void> {
    const { game } = this, turn = this.asked = ++this.turn;
    const tick = await this.o.onward(level, tape, safe.map(w => w.tick)).catch(() => null);
    if (turn !== this.asked) return;
    this.asked = 0;
    const from = safe.find(w => w.tick === tick);
    // by now they may have made it, have put one down themself, or look at something else
    if (!from || game.level !== level || game.from || game.status === 'won' || !this.o.counts()) return;
    game.from = from;
    game.given = this.gave = true;
    this.o.say('Practice from here', 'You begin at the flag until you make it once');
    this.o.onFlag({ x: from.player.x + PLAYER_W / 2, y: from.player.y });
  }

  private made(): void {
    const { game } = this;
    this.asked = 0;
    if (!game.practising || !game.given) return;
    game.from = null;
    game.given = this.gave = false;
    this.falls = [];
    this.o.say('You can do it', 'Now for real, from the start');
  }
}
