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
import { onTop } from '../solid';
import { Carry, ticks } from './carry';
import { Schedule, type Plan } from './often';

export { OFTEN, type Plan } from './often';

/** Whoever is not ready this long into a try waits for the next one. The proof that one can get to them covers it. */
const LATE = ticks(1.5);
/** How often it explains itself. */
const EXPLAIN = 2;

export interface Options {
  has(id: string): boolean;
  /** Somebody new came along to the flag. */
  onJoin(who: Creature): void;
  plan?: Plan;
  keep?(plan: Plan): void;
  random?(): number;
  /** Where in this level? Left out: the engine looks for a proven place. */
  find?: typeof placeAsync;
}
/** practising, from: see ../practice.ts. */
export type Host = Pick<GameApi, 'level' | 'world' | 'status' | 'mode' | 'restart' | 'on' | 'overlay'> & { readonly practising: boolean; readonly from: World | null };

/**
 * Meeting somebody new: now and then somebody sleeps in a level. Watches the game
 * from outside, whatever mode is being played: counts the rounds, puts one of them
 * at a time into a level, and says when they joined. How often, and in which round
 * of a map, is decided in often.ts. Nothing counts from the practice flag, so
 * nobody shows up there: they wait for the next run from the start.
 */
export class Encounters {
  private readonly schedule: Schedule;
  /** Whose turn it is. Stays the same until it is over, whatever happens to the level. */
  private guest: Creature | null = null;
  /** In this level right now. */
  private current: Carry | null = null;
  /** Ready, but the try had already begun. */
  private ready: Carry | null = null;
  private joined: { who: Creature; at: Vec; facing: 1 | -1; since: number } | null = null;
  private place: { at: Vec; level: Level } | null = null;
  /** The level as it was looked at last, and the try with its time. */
  private level: Level | null = null;
  private world: World | null = null;
  private time = 0;
  /** The map with its seed, the rounds there have been on it, and whether this one is won. */
  private map = '';
  private round = 0;
  private beaten = false;
  /** Somebody should come in this round. */
  private comes = false;
  private turn = 0;
  /** The turn in which a place is being looked for right now. */
  private looking = 0;
  private _on = true;

  constructor(private readonly game: Host, private readonly options: Options) {
    this.schedule = new Schedule(options.plan ?? {}, options.keep, options.random);
    game.overlay((g, view) => {
      if (game.mode !== 'play') return;
      this.look(); // while somebody builds, nothing ticks
      if (this.joined) this.drawJoined(g, view); else if (!game.practising) this.current?.draw(g, view);
    });
    game.on('tick', world => this.tick(world));
    game.on('level', () => this.arrived());
    game.on('status', status => { if (status === 'won' && game.mode === 'play' && !game.practising) this.won(); });
  }

  /** Modes in which nobody should turn up switch this off. Whoever was there comes back when it is on again. */
  get on(): boolean { return this._on; }
  set on(on) {
    if (on === this._on) return;
    this._on = on;
    this.clear();
    this.map = ''; // whatever is there now is the first round
    if (on && this.guest) void this.prepare();
  }

  /** For tests and the console. */
  get now(): { who: string; here: boolean } | null { return this.guest && { who: this.guest.id, here: !!this.current }; }

  /** Somebody comes in this level, now. For trying it out. */
  async meet(id?: string): Promise<string> {
    const who = id ? CREATURES.find(c => c.id === id) : this.stranger();
    if (!who) return id ? `Nobody is called "${id}"` : 'Everybody is here already';
    this.clear();
    this.guest = who;
    await this.prepare();
    this.game.restart();
    return this.guest ? who.name : 'No place for that in this level';
  }

  // ── What happens in the game ────────────────────────────────────────────

  private clear(): void {
    this.turn++;
    this.current = this.ready = this.joined = null;
  }

  /** Another level, or a changed one. */
  private arrived(): void {
    this.level = this.game.level;
    this.clear();
    this.count();
    if (!this.on) return;
    this.arrange();
    if (this.guest) void this.prepare();
  }

  /**
   * The level can change in the middle of a try without a word, when somebody
   * builds. Whoever is there stays. If something stands in their place, they are
   * on top of it at once, and move over as soon as another place is proven.
   */
  private look(): void {
    const { level } = this.game, before = this.level;
    if (level === before) return;
    if (level.mapId !== before?.mapId || level.seed !== before.seed) { this.arrived(); return; }
    this.level = level;
    if (this.place) this.current?.move(onTop(level, this.place.at));
    // whoever is looking for a place already looks again afterwards
    if (this.on && this.guest && this.looking !== this.turn) void this.prepare();
  }

  /** Has another round begun, and is it one in which somebody comes? A fall, or some help, is still the same round. */
  private count(): void {
    const { mapId, seed } = this.game.level, map = `${mapId} ${seed}`;
    if (map === this.map && !this.beaten) return;
    this.round = map === this.map ? this.round + 1 : 1;
    this.map = map;
    this.beaten = false;
    this.comes = this.on && this.schedule.comes(this.round);
  }

  private tick(world: World): void {
    if (this.game.mode !== 'play' || !this.on) return;
    this.look();
    // a world that goes on where the last one was is still the same try, only with other pieces in it
    const again = world !== this.world && (!this.world || world.tick <= this.time);
    this.world = world;
    this.time = world.tick;
    if (again) {
      this.joined = null;
      this.current?.restart();
      this.count();
      // the same level once more, and somebody is due
      if (this.arrange()) void this.prepare();
    }
    if (this.game.practising) return;
    if (this.ready && !this.current && world.tick <= LATE) {
      this.current = this.ready;
      this.ready = null;
      this.schedule.told();
    }
    this.current?.step(world.player, world.tick);
  }

  private won(): void {
    const { current } = this;
    if (!this.on || isEdited(this.game.level)) return;
    this.beaten = true;
    if (!current) { if (!this.guest) this.schedule.round(); return; }
    if (!current.near) { this.over(current.who, false); return; }
    const { player } = this.game.world, { goal } = this.game.level, map = mapById(this.game.level.mapId);
    // next to the flag, on the side where there is ground to stand on
    const from = player.x + PLAYER_W / 2 < goal.col * TILE + TILE / 2 ? -1 : 1;
    const side = [from, -from].find(s => baseAt(map, goal.col + s, goal.row) === '.' && baseAt(map, goal.col + s, goal.row + 1) !== '.') ?? 0;
    const at = { x: goal.col * TILE + (TILE - PLAYER_W) / 2 + side * TILE * 1.2, y: (goal.row + 1) * TILE - PLAYER_H };
    this.joined = { who: current.who, at, facing: side > 0 ? -1 : 1, since: -1 };
    this.over(current.who, true);
    this.options.onJoin(current.who);
  }

  /** They came along, or they are gone for this time. */
  private over(who: Creature, joined: boolean): void {
    this.schedule.over(who.id, joined);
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
    if (this.guest || !this.comes || isEdited(this.game.level)) return false;
    this.guest = this.stranger() ?? null;
    return !!this.guest;
  }

  /** Finds a place in this level, the old one if it is still good. Where there is none, the next round gets a chance. */
  private async prepare(): Promise<void> {
    const { guest } = this, turn = ++this.turn;
    if (!guest) return;
    let level: Level, place: Vec | null;
    this.looking = turn;
    do {
      level = this.level = this.game.level;
      const same = this.place && this.place.level.mapId === level.mapId && this.place.level.seed === level.seed ? this.place.at : undefined;
      place = await (this.options.find ?? placeAsync)(level, { seed: randomSeed(), after: LATE, ...(same ? { keep: same } : {}) }).catch(() => null);
      if (turn !== this.turn) return; // another level has come, or another round
    } while (level !== this.game.level); // somebody has gone on building meanwhile
    this.looking = 0;
    if (!place) {
      if (this.current) return;
      this.ready = this.guest = null;
      this.comes = false;
      return;
    }
    this.place = { at: place, level };
    if (this.current) { this.current.move(place); return; }
    this.ready = new Carry({ who: guest, level, place, explain: this.schedule.explains(EXPLAIN) });
  }

  // ── The happy moment ────────────────────────────────────────────────────

  /** Awake at last: they dance next to the flag until the next round begins. */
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
