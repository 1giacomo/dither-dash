import { STEP } from '../core/constants';
import { randomSeed } from '../core/rng';
import type { CharacterDef, InputFrame, Level, Vec, View, World } from '../core/types';
import { ditherRect } from '../design/dither';
import { glitch } from '../design/glitch';
import { COLOR } from '../design/palette';
import { generate, pack, type Way } from '../generator';
import { asleep } from '../characters';
import { MAPS, mapById, worldOf } from '../maps';
import { timeScale } from '../pieces/powers/act';
import { Gone, swapLevel } from '../sim/swap';
import { cloneWorld, createWorld, stepPieces, stepWorld } from '../sim/world';
import type { GameApi, GameEvents, Status } from './api';
import { momentOf } from './practice';
import { drawWorld, type Ended } from './render';
import { Scenery } from './scenery';
import { Screen } from './screen';

const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

/** Ticks of a run that are remembered. Whoever takes longer was not on their way. */
const MEMORY = 5400;

/** Before the first tick nobody has touched the ground yet, but it should look like it. */
const resting = (c: CharacterDef, how: 'awake' | 'asleep'): CharacterDef =>
  how === 'asleep' ? asleep(c) : { ...c, draw: (g, player, view) => c.draw(g, { ...player, grounded: true }, view) };

type Draw = (g: CanvasRenderingContext2D, view: View) => void;

export class Game implements GameApi {
  level!: Level;
  world!: World;
  status: Status = 'playing';
  paused = false;
  speed = 1;
  shown: GameApi['shown'] = null;
  /** Somebody else has the keys: the title, which plays by itself. Gets what the player holds down. Until the next restart. */
  pilot: ((own: () => InputFrame) => InputFrame) | null = null;
  /** The level has not begun: the character stands or sleeps at the start, and nothing moves until this is false again. */
  waiting: false | 'awake' | 'asleep' = false;
  /** Id of the map whose colors this level wears instead of its own. Drawing only. */
  look: string | null = null;
  /** Where a restart begins: a moment to practice from, see practice.ts. null = at the start. */
  from: World | null = null;
  /** The flag there was put down by the game and not by the player, see stumbles.ts. */
  given = false;
  /** This run began there, so it is not a whole one. */
  practising = false;
  private _mode: 'play' | 'edit' = 'play';
  private _god = false;
  /** How much of the picture lies in the dark, because something else is in front of it. 0 … 1. */
  dim = 0;
  private screen: Screen;
  private scenery = new Scenery();
  private underlays = new Set<Draw>();
  private overlays = new Set<Draw>();
  private listeners = new Map<keyof GameEvents, Set<(value: any) => void>>();
  private last = 0;
  private owed = 0;
  /** Seconds of play, for drawing. Stands still while paused. */
  time = 0;
  private ended: Ended | null = null;
  /** The run so far, for the engine that plays against it. */
  private keys: InputFrame[] = [];
  private went: Vec[] = [];
  private used = new Set<number>();
  private stale = true;
  /** A shield kept them alive. Nobody can count on going that way again. */
  private saved = false;
  /** The level changed on the way, so nobody can go that way from the start. */
  private swapped = false;
  /** While the world stands still, what was taken away can come back just as it was: in the level, and where the flag stands. */
  private gone = new Gone();
  private goneThere = new Gone();
  /** Something was changed since the world last moved. */
  private changed = false;
  /** The flag, when what it stood on is gone. */
  private fallen: World | null = null;
  /** How torn the picture is. Jumps up on death, then settles. */
  tear = 0;
  private quiet = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(readonly canvas: HTMLCanvasElement, public character: CharacterDef, readonly readInput: () => InputFrame, level?: Level) {
    this.screen = new Screen(canvas);
    this.setLevel(level ?? generate({ map: MAPS[0]!, seed: randomSeed(), difficulty: 0.2 }));
    requestAnimationFrame(t => { this.last = t; this.frame(t); });
  }

  // ── GameApi ─────────────────────────────────────────────────────────────
  get mode() { return this._mode; }
  set mode(mode) {
    if (mode === this._mode) return;
    this._mode = mode;
    this.from = null;
    this.given = false;
    this.restart();
    this.emit('mode', mode);
  }
  /** The person asked for less motion. */
  get calm(): boolean { return this.quiet.matches; }
  get god() { return this._god; }
  set god(on) { this._god = this.world.god = on; }

  setLevel(level: Level): void {
    this.level = level;
    this.from = null;
    this.given = false;
    this.restart();
    this.emit('level', level);
  }
  /**
   * Another version of this level, on the same map, in the middle of the run: the
   * player, the clock and every piece that is still there go on as they were. No
   * `level` event, because nobody has to begin anew. Until the next restart there
   * is no `way` and no `tape`.
   */
  swap(level: Level): void {
    this.level = level;
    this.changed = true;
    swapLevel(this.world, level, this.gone);
    // the practice flag stays, unless nobody could stand there any more. It is back when that is
    const flag = this.from ?? this.fallen;
    if (flag) {
      swapLevel(flag, level, this.goneThere);
      this.from = momentOf(flag);
      this.fallen = this.from ? null : flag;
    }
    this.swapped = true;
  }
  newLevel(o: { mapId?: string; seed?: number; difficulty?: number } = {}): Level {
    const level = generate({
      map: mapById(o.mapId ?? worldOf(this.level.mapId)),
      seed: o.seed ?? randomSeed(),
      difficulty: o.difficulty ?? this.level.difficulty,
    });
    this.setLevel(level);
    return level;
  }
  /** The world moves on: what is gone now stays gone. */
  private settle(): void {
    if (!this.changed) return;
    this.changed = false;
    this.gone = new Gone(); this.goneThere = new Gone();
    this.fallen = null;
  }
  restart(): void {
    this.settle();
    this.world = this.from ? cloneWorld(this.from) : createWorld(this.level);
    this.practising = !!this.from;
    this.world.god = this._god;
    // whoever still holds jump from before has to press it again
    this.world.player.jumpHeld = true;
    this.ended = null;
    this.keys = []; this.went = []; this.used.clear(); this.stale = true; this.saved = this.swapped = false;
    this.owed = 0;
    this.pilot = null; this.waiting = false;
    this.setStatus('playing');
  }
  /** Nobody held anything before this moment: the very next press counts, also a jump. */
  freshKeys(): void {
    const { player } = this.world;
    // the keys would only show one long jump, and that is not how it went
    if (player.jumpHeld && !this.stale) this.swapped = true;
    player.jumpHeld = this.stale = false;
  }
  stepOnce(): void { this.tick(); }
  /** How the player got to where they are. null = they took too long to call it a way, a power-up had to save them, the level changed on the way, or they only practiced. */
  get way(): Way | null {
    return this.keys.length < MEMORY && !this.saved && !this.swapped && !this.practising ? { path: this.went, used: [...this.used], keys: pack(this.keys) } : null;
  }

  /** The keys of this run, packed. Unlike `way`, also when a power-up saved it. null = it took too long to remember, or the level changed on the way. */
  get tape(): number[] | null { return this.keys.length < MEMORY && !this.swapped ? pack(this.keys) : null; }

  /** Where the picture ends, in px of the level. */
  get bottom(): number { return this.screen.bottom; }
  toLevel(clientX: number, clientY: number): Vec { return this.screen.toLevel(clientX, clientY); }
  underlay(draw: Draw) {
    this.underlays.add(draw);
    return () => void this.underlays.delete(draw);
  }
  overlay(draw: Draw) {
    this.overlays.add(draw);
    return () => void this.overlays.delete(draw);
  }
  on<K extends keyof GameEvents>(type: K, listener: (value: GameEvents[K]) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
    return () => void this.listeners.get(type)!.delete(listener);
  }

  // ── Loop ────────────────────────────────────────────────────────────────
  private emit<K extends keyof GameEvents>(type: K, value: GameEvents[K]) {
    this.listeners.get(type)?.forEach(l => l(value));
  }
  private setStatus(status: Status) {
    if (status === this.status) return;
    this.status = status;
    this.emit('status', status);
  }

  private tick(): void {
    this.settle();
    if (this._mode === 'edit') { stepPieces(this.world, this.shown?.(this.world.tick)); return; }
    const playing = this.status === 'playing', input = !playing ? IDLE : this.pilot ? this.pilot(this.readInput) : this.readInput();
    const events = stepWorld(this.world, input);
    this.emit('tick', this.world);
    if (playing && this.keys.length < MEMORY) {
      const { x, y, grounded, groundPiece } = this.world.player;
      // a jump key that was held since before the start does nothing until it is let go
      this.stale &&= input.jump;
      this.keys.push({ ...input, jump: input.jump && !this.stale });
      this.went.push({ x, y });
      if (grounded && groundPiece) this.used.add(groundPiece);
    }
    if (!events.length) return;
    this.emit('sim', events);
    for (const e of events) {
      if (e.type === 'die' || e.type === 'finish') this.ended = { won: e.type === 'finish', x: e.x, y: e.y, at: this.time };
      if (e.type === 'die') { this.tear = 1; this.setStatus('dead'); }
      if (e.type === 'finish') this.setStatus('won');
      if (e.type === 'power' && e.what === 'hit') this.saved = true;
    }
  }

  private frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    // a tab that was in the background must not fast-forward
    const passed = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused) {
      this.time += passed;
      if (!this.waiting) this.owed += passed * this.speed * timeScale(this.world.player);
      while (this.owed >= STEP) { this.owed -= STEP; this.tick(); }
    }
    this.tear = Math.max(0, this.tear - passed * 2.2);
    const { g, bottom } = this.screen, view: View = { time: this.time, calm: this.calm, bottom };
    drawWorld(g, this.world, this.waiting ? resting(this.character, this.waiting) : this.character, view, this.scenery, { underlays: this.underlays, ended: this.ended, theme: this.look === null ? null : mapById(this.look).theme });
    if (!view.calm) glitch(g, this.tear, this.time);
    for (const draw of this.overlays) { g.save(); draw(g, view); g.restore(); }
    if (this.dim) ditherRect(g, { x: 0, y: 0, w: g.canvas.width, h: g.canvas.height }, COLOR.night, this.dim);
    this.screen.show();
  };
}
