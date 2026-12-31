import { HEIGHT, STEP, WIDTH } from '../core/constants';
import { randomSeed } from '../core/rng';
import type { CharacterDef, InputFrame, Level, Vec, View, World } from '../core/types';
import { glitch } from '../design/glitch';
import { generate, pack, type Way } from '../generator';
import { asleep } from '../characters';
import { MAPS, mapById } from '../maps';
import { timeScale } from '../pieces/powers/act';
import { cloneWorld, createWorld, stepPieces, stepWorld } from '../sim/world';
import type { GameApi, GameEvents, Status } from './api';
import { Around } from './around';
import { drawWorld, type Ended } from './render';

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
  /** This run began there, so it is not a whole one. */
  practising = false;
  private _mode: 'play' | 'edit' = 'play';
  private _god = false;
  private g: CanvasRenderingContext2D;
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
  /** How torn the picture is. Jumps up on death, then settles. */
  tear = 0;
  private quiet = matchMedia('(prefers-reduced-motion: reduce)');
  private around: Around;

  constructor(readonly canvas: HTMLCanvasElement, public character: CharacterDef, readonly readInput: () => InputFrame, level?: Level) {
    canvas.width = WIDTH; canvas.height = HEIGHT;
    this.g = canvas.getContext('2d')!;
    this.around = new Around(canvas);
    this.setLevel(level ?? generate({ map: MAPS[0]!, seed: randomSeed(), difficulty: 0.2 }));
    addEventListener('resize', () => this.fit());
    this.fit();
    requestAnimationFrame(t => { this.last = t; this.frame(t); });
  }

  // ── GameApi ─────────────────────────────────────────────────────────────
  get mode() { return this._mode; }
  set mode(mode) {
    if (mode === this._mode) return;
    this._mode = mode;
    this.from = null;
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
    this.restart();
    this.emit('level', level);
  }
  newLevel(o: { mapId?: string; seed?: number; difficulty?: number } = {}): Level {
    const level = generate({
      map: mapById(o.mapId ?? this.level.mapId),
      seed: o.seed ?? randomSeed(),
      difficulty: o.difficulty ?? this.level.difficulty,
    });
    this.setLevel(level);
    return level;
  }
  restart(): void {
    this.world = this.from ? cloneWorld(this.from) : createWorld(this.level);
    this.practising = !!this.from;
    this.world.god = this._god;
    // whoever still holds jump from before has to press it again
    this.world.player.jumpHeld = true;
    this.ended = null;
    this.keys = []; this.went = []; this.used.clear(); this.stale = true; this.saved = false;
    this.owed = 0;
    this.pilot = null; this.waiting = false;
    this.setStatus('playing');
  }
  /** Nobody held anything before this moment: the very next press counts, also a jump. */
  freshKeys(): void { this.world.player.jumpHeld = this.stale = false; }
  stepOnce(): void { this.tick(); }
  /** How the player got to where they are. null = they took too long to call it a way, a power-up had to save them, or they only practiced. */
  get way(): Way | null {
    return this.keys.length < MEMORY && !this.saved && !this.practising ? { path: this.went, used: [...this.used], keys: pack(this.keys) } : null;
  }

  /** The keys of this run, packed. Unlike `way`, also when a power-up saved it. null = it took too long to remember. */
  get tape(): number[] | null { return this.keys.length < MEMORY ? pack(this.keys) : null; }

  toLevel(clientX: number, clientY: number) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * WIDTH, y: ((clientY - r.top) / r.height) * HEIGHT };
  }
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
    const view: View = { time: this.time, calm: this.calm };
    drawWorld(this.g, this.world, this.waiting ? resting(this.character, this.waiting) : this.character, view, this.around, { underlays: this.underlays, ended: this.ended, theme: this.look === null ? null : mapById(this.look).theme });
    if (!view.calm) glitch(this.g, this.tear, this.time);
    for (const draw of this.overlays) { this.g.save(); draw(this.g, view); this.g.restore(); }
  };

  /** Biggest size at which every level pixel is a whole number of screen pixels. */
  private fit(): void {
    const room = this.canvas.parentElement!, dpr = devicePixelRatio;
    const scale = Math.max(1, Math.floor(Math.min(room.clientWidth / WIDTH, room.clientHeight / HEIGHT) * dpr));
    this.canvas.style.width = `${(WIDTH * scale) / dpr}px`;
    this.canvas.style.height = `${(HEIGHT * scale) / dpr}px`;
    this.around.fit(scale / dpr);
  }
}
