import { PLAYER_H, PLAYER_W, TILE } from '../../core/constants';
import { randomSeed } from '../../core/rng';
import type { Level, Vec, View, World } from '../../core/types';
import { CREATURES, rarityOf } from '../../characters';
import type { Creature } from '../../characters/creature';
import { drawDanceOf } from '../../characters/dance';
import { noise } from '../../design/glitch';
import { COLOR } from '../../design/palette';
import { placeAsync } from '../../generator';
import { baseAt, mapById } from '../../maps';
import type { GameApi } from '../api';
import { isEdited } from '../rounds';
import { Carry } from './carry';
import { ticks, type Encounter } from './encounter';
import { Schedule, type Plan, type Way } from './often';
import { LANDS, Package } from './package';
import { Stranger } from './stranger';

export { OFTEN, WAYS, type Plan, type Way } from './often';

/** Whoever is not ready this long into a try waits for the next one. The proof that one can get to them covers it. */
const LATE = ticks(1.5);
/** How often each way explains itself. */
const EXPLAIN = 2;
/** Seconds a run is thought to take when the level doesn't say. */
const USUAL = 8;

export interface Options {
  has(id: string): boolean;
  /** Somebody new came along to the flag. */
  onJoin(who: Creature, way: Way): void;
  plan?: Plan;
  keep?(plan: Plan): void;
  random?(): number;
  /** Where in this level? Left out: the engine looks for a proven place. */
  find?: typeof placeAsync;
}
/** practising, from: see ../practice.ts. */
export type Host = Pick<GameApi, 'level' | 'world' | 'status' | 'mode' | 'restart' | 'on' | 'overlay' | 'underlay'> & { readonly practising: boolean; readonly from: World | null };

/**
 * Meeting somebody new. Watches the game from outside, whatever mode is being
 * played: counts the rounds, lets one stranger turn up at a time, and says when
 * they joined. How often is decided in often.ts. Nothing counts from the practice
 * flag, so nobody shows up there: they wait for the next run from the start.
 */
export class Encounters {
  private readonly schedule: Schedule;
  /** Whose turn it is. Stays the same until it is over, whatever happens to the level. */
  private guest: { who: Creature; way: Way } | null = null;
  /** In this level right now. */
  private current: Encounter | null = null;
  /** Ready, but the try had already begun. */
  private ready: Encounter | null = null;
  /** Too late for them, but still in sight. */
  private leaving: Encounter | null = null;
  private joined: { who: Creature; at: Vec; facing: 1 | -1; since: number } | null = null;
  private place: { at: Vec; level: Level } | null = null;
  private world: World | null = null;
  private turn = 0;
  private _on = true;

  constructor(private readonly game: Host, private readonly options: Options) {
    this.schedule = new Schedule(options.plan ?? {}, options.keep, options.random);
    game.underlay((g, view) => { if (game.mode === 'play') this.seen?.behind?.(g, view); });
    game.overlay((g, view) => {
      if (game.mode !== 'play') return;
      if (this.joined) this.drawJoined(g, view); else this.seen?.front?.(g, view);
    });
    game.on('tick', world => this.tick(world));
    game.on('level', () => this.arrived());
    game.on('status', status => {
      if (game.mode !== 'play' || game.practising) return;
      if (status === 'dead' && !game.from && this.current && !this.current.died()) this.over(false);
      if (status === 'won') this.won();
    });
  }

  /** Modes in which nobody should turn up switch this off. Whoever was there comes back when it is on again. */
  get on(): boolean { return this._on; }
  set on(on) {
    if (on === this._on) return;
    this._on = on;
    this.clear();
    if (on && this.guest) void this.prepare();
  }

  private get seen(): Encounter | null { return this.game.practising ? null : this.current ?? this.leaving; }
  /** For tests and the console. */
  get now(): { way: Way; who: string; here: boolean } | null { return this.guest && { way: this.guest.way, who: this.guest.who.id, here: !!this.current }; }

  /** Somebody comes in this level, now. For trying it out. */
  async meet(way: Way, id?: string): Promise<string> {
    const who = id ? CREATURES.find(c => c.id === id) : this.stranger();
    if (!who) return id ? `Nobody is called "${id}"` : 'Everybody is here already';
    this.clear();
    this.guest = { who, way };
    await this.prepare();
    this.game.restart();
    return this.guest ? `${who.name}: ${this.guest.way}` : 'No place for that in this level';
  }

  // ── What happens in the game ────────────────────────────────────────────

  private clear(): void {
    this.turn++;
    this.current = this.ready = this.leaving = this.joined = null;
  }

  /** Another level, or a changed one. */
  private arrived(): void {
    this.clear();
    if (!this.on) return;
    this.arrange();
    if (this.guest) void this.prepare();
  }

  private tick(world: World): void {
    if (this.game.mode !== 'play' || !this.on) return;
    if (world !== this.world) {
      this.world = world;
      this.leaving = this.joined = null;
      this.current?.restart();
      // the same level once more, and somebody is due
      if (this.arrange()) void this.prepare();
    }
    if (this.game.practising) return;
    if (this.ready && !this.current && world.tick <= LATE) {
      this.current = this.ready;
      this.ready = null;
      this.current.restart(world.tick);
      this.schedule.told(this.current.way);
    }
    this.seen?.step(world.player, world.tick);
    if (this.current?.gone && !world.player.finished) this.over(false);
  }

  private won(): void {
    const { current } = this;
    if (!this.on || isEdited(this.game.level)) return;
    if (!current) { if (!this.guest) this.schedule.round(); return; }
    if (!current.near) { this.over(false); return; }
    const { player } = this.game.world, { goal } = this.game.level, map = mapById(this.game.level.mapId);
    // next to the flag, on the side where there is ground to stand on
    const from = player.x + PLAYER_W / 2 < goal.col * TILE + TILE / 2 ? -1 : 1;
    const side = [from, -from].find(s => baseAt(map, goal.col + s, goal.row) === '.' && baseAt(map, goal.col + s, goal.row + 1) !== '.') ?? 0;
    const at = { x: goal.col * TILE + (TILE - PLAYER_W) / 2 + side * TILE * 1.2, y: (goal.row + 1) * TILE - PLAYER_H };
    this.joined = { who: current.who, at, facing: side > 0 ? -1 : 1, since: -1 };
    this.over(true);
    this.options.onJoin(current.who, current.way);
  }

  /** They came along, or they are gone for this time. */
  private over(joined: boolean): void {
    if (!this.current) return;
    this.schedule.over(this.current.way, this.current.who.id, joined);
    this.leaving = joined ? null : this.current;
    this.current = this.guest = this.place = null;
  }

  // ── Setting it up ───────────────────────────────────────────────────────

  private stranger(): Creature | undefined {
    const strangers = CREATURES.flatMap(c => { const rarity = rarityOf(c.id); return rarity && !this.options.has(c.id) ? [{ id: c.id, rarity }] : []; });
    const id = this.schedule.who(strangers);
    return CREATURES.find(c => c.id === id);
  }

  /** Is it time, and is there somebody? True when that is new. */
  private arrange(): boolean {
    if (this.guest || !this.schedule.due || isEdited(this.game.level)) return false;
    const way = this.schedule.way(), who = way && this.stranger();
    if (!way || !who) return false;
    this.guest = { who, way };
    return true;
  }

  /** Finds a place in this level. Where there is none, somebody comes in another way. */
  private async prepare(): Promise<void> {
    const { guest, game: { level } } = this, turn = ++this.turn;
    if (!guest) return;
    const same = this.place && this.place.level.mapId === level.mapId && this.place.level.seed === level.seed ? this.place.at : undefined;
    const tried: Way[] = [];
    for (let way: Way | undefined = guest.way; way; way = this.schedule.way(tried)) {
      tried.push(way);
      const place = way === 'stranger' ? { x: 0, y: 0 } : await (this.options.find ?? placeAsync)(level, {
        seed: randomSeed(), after: LATE + (way === 'package' ? LANDS : 0), open: way === 'package', ...(same ? { keep: same } : {}),
      }).catch(() => null);
      if (turn !== this.turn) return; // the level has changed meanwhile
      if (!place) continue;
      this.guest = { who: guest.who, way };
      this.place = way === 'stranger' ? null : { at: place, level };
      const setting = { who: guest.who, level, place, explain: this.schedule.explains(way, EXPLAIN), seconds: runOf(level) };
      this.ready = way === 'package' ? new Package(setting) : way === 'stranger' ? new Stranger(setting) : new Carry(setting);
      return;
    }
    this.guest = null; // still due, so the next level gets a chance
  }

  // ── The happy moment ────────────────────────────────────────────────────

  /** Out of the box, awake, or simply here: they dance next to the flag until the next round begins. */
  private drawJoined(g: CanvasRenderingContext2D, view: View): void {
    const { joined } = this;
    if (!joined) return;
    if (joined.since < 0) joined.since = view.time;
    const { who, at, facing, since } = joined, age = view.time - since;
    drawDanceOf(g, who, at.x, at.y, facing, { ...view, time: age });
    if (view.calm || age > 0.8) return;
    for (let i = 0; i < 22; i++) {
      const turn = noise(i, 11) * Math.PI * 2, far = (8 + noise(i, 12) * 26) * (1 - (1 - age / 0.8) ** 2);
      if (noise(i, 13) < age / 0.8 - 0.2) continue;
      g.fillStyle = [COLOR.ink, who.color, who.shade][i % 3]!;
      const size = i % 4 ? 1 : 2;
      g.fillRect(Math.round(at.x + PLAYER_W / 2 + Math.cos(turn) * far), Math.round(at.y + 4 + Math.sin(turn) * far * 0.8 - 6 * age), size, size);
    }
  }
}

/** Seconds the engine's own run through this level takes. */
const runOf = (level: Level): number => (level.proof ? level.proof.reduce((sum, n, i) => sum + (i % 2 ? n : 0), 0) / 60 : USUAL);
