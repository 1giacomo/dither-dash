import { PLAYER_W, STEP, TILE } from '../core/constants';
import { standIn } from '../core/geometry';
import type { Level, SimEvent, Vec, World } from '../core/types';
import { cloneWorld } from '../sim/world';
import type { Game } from './game';
import { HERE, momentOf } from './practice';

/** So many falls behind the same place bring the flag, and two places this close together are the same one. */
export const FALLS = 3, SAME = 4 * TILE;
/** Closer to the start than this, a flag saves nobody anything. They are told about the key as long as they are this close. */
export const AWAY = 6 * TILE;
/** Seconds it takes to read that, all tries together: whoever runs off at once sees it again at the next start. */
export const READ = 3;
/** Ticks between two moments that are remembered, and how many of them. */
const EVERY = 12, MOST = 80;
/** Seconds before a fall that are too late already: they were on their way into it. */
const LATE = 0.35;
/** How many of the last moments are looked at, how many of them somebody has to get on from, and how far apart those are, in s. */
const LOOKS = 20, TRIES = 3, APART = 0.8;

/** `world` only once it may be needed. */
interface Stand extends Vec { time: number; tick: number; world: World | null }

export interface StumblesOptions {
  /** They know the flag already, from another visit. */
  known: boolean;
  /** Now they do. */
  onKnown(): void;
  /** Is this a level where falls count? */
  counts(): boolean;
  /** From which of these ticks can one still get to the goal? See generator/onward.ts. */
  onward(level: Level, tape: number[], ticks: number[]): Promise<number | null>;
  say(text: string, more: string): void;
  /** The flag has just come, and this is where. */
  onFlag(at: Vec): void;
}

/**
 * How one learns about the practice flag: the first time somebody keeps falling
 * behind the same place, they find it there. The game puts it at the last safe spot
 * they stood on, and only where there is a way on to the goal. They begin there
 * until they have made it once, or take it away. Then the next try begins at the
 * start and counts, and they are told the key. From then on it is theirs to put
 * down: this happens once, and never to somebody who has used the flag already.
 */
export class Stumbles {
  /** Where they stood in this try, every now and then. */
  private stands: Stand[] = [];
  /** Where they stood last, before each fall on this level. */
  private falls: Vec[] = [];
  private level: Level | null = null;
  private known: boolean;
  /** Seconds they still have to be told that they can put one down themself. */
  private left = 0;
  /** The flag is gone, and they are at the start: this is where they are told. */
  tells = false;
  /** Of the question that is still open. 0 = there is none. */
  private asked = 0;
  private turn = 0;

  constructor(private game: Pick<Game, 'on' | 'level' | 'world' | 'status' | 'from' | 'given' | 'practising' | 'tape'>, private o: StumblesOptions) {
    this.known = o.known;
    const anew = () => { this.level = null; this.forget(); };
    game.on('level', anew);
    game.on('mode', anew);
    game.on('tick', world => { this.learn(world); if (!this.known) this.remember(world); });
    game.on('sim', (events: SimEvent[]) => { for (const e of events) { if (e.type === 'die') this.fell(); if (e.type === 'finish') this.made(); } });
  }
  private forget(): void { this.stands = []; this.falls = []; this.asked = 0; }

  /** They are at the flag the game has put down, and could say no to it. */
  get here(): boolean {
    const { from, given, practising, status, world: { player } } = this.game;
    return !!from && given && practising && status === 'playing' && Math.hypot(from.player.x - player.x, from.player.y - player.y) <= HERE;
  }

  private know(): void {
    if (this.known) return;
    this.known = true;
    this.forget();
    this.o.onKnown();
  }
  private learn({ player }: World): void {
    const { from, given, level } = this.game;
    if (from && !given) { this.know(); this.left = 0; } // they have put one down themself
    const start = standIn(level.start), near = Math.hypot(player.x - start.x, player.y - start.y) < AWAY;
    this.tells = this.left > 0 && !from && near && this.game.status === 'playing' && this.o.counts();
    if (this.tells) this.left -= STEP;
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
    if (this.known || game.from || !this.o.counts()) return;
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
    if (!from || this.known || game.level !== level || game.from || game.status === 'won' || !this.o.counts()) return;
    game.from = from;
    game.given = true;
    this.left = READ;
    this.know();
    this.o.say('Practice from here', 'You begin at the flag until you make it once');
    this.o.onFlag({ x: from.player.x + PLAYER_W / 2, y: from.player.y });
  }

  private made(): void {
    const { game } = this;
    this.asked = 0;
    if (!game.practising || !game.given) return;
    game.from = null;
    game.given = false;
    this.o.say('You can do it', 'Now for real, from the start');
  }
}
