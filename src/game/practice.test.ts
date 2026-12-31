import { describe, expect, it } from 'vitest';
import type { InputFrame, Level, Piece, SimEvent, World } from '../core/types';
import { mapById } from '../maps';
import { makePiece } from '../pieces';
import { cloneWorld, createWorld, stepWorld } from '../sim/world';
import type { GameEvents } from './api';
import { isPractice, momentOf, Practice, type Stage } from './practice';

const keys = (over: Partial<InputFrame> = {}): InputFrame => ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });
/** First light: ground on the left, up to column 2. Rows count from here: its top is at 13. */
const TOP = mapById('first-light').starts[0]!.row - 12;
const at = (type: string, col: number, row: number, extra: Partial<Piece> = {}): Piece => ({ ...makePiece(type, 1, col, row + TOP), ...extra });
const level = (...pieces: Piece[]): Level => ({
  mapId: 'first-light', seed: 1, difficulty: 0.5, start: { col: 1, row: 12 + TOP }, goal: { col: 30, row: 12 + TOP }, pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })),
});

/** What the game does with a flag, without a screen. */
class Mini implements Stage {
  world: World;
  status: Stage['status'] = 'playing';
  mode: Stage['mode'] = 'play';
  paused = false;
  from: World | null = null;
  practising = false;
  /** How often what R does was asked for, and what the player was told. */
  restarts = 0;
  said: string[] = [];
  readonly flag: Practice;
  private heard: ((events: SimEvent[]) => void)[] = [];
  constructor(private level: Level) {
    this.world = createWorld(level);
    this.flag = new Practice(this, () => { this.restarts++; this.restart(); }, text => this.said.push(text));
  }
  underlay() { return () => {}; }
  overlay() { return () => {}; }
  on<K extends keyof GameEvents>(type: K, listener: (value: GameEvents[K]) => void) {
    if (type === 'sim') this.heard.push(listener as (events: SimEvent[]) => void);
    return () => {};
  }
  tell(...events: SimEvent[]) { for (const l of this.heard) l(events); }
  restart() {
    this.world = this.from ? cloneWorld(this.from) : createWorld(this.level);
    this.practising = this.from !== null;
    this.status = 'playing';
  }
  play(ticks: number, input = keys()) {
    for (let t = 0; t < ticks; t++) stepWorld(this.world, input);
    if (this.world.player.dead) this.status = 'dead';
  }
}
/** Presses the key and returns what the player is told. */
const pressFlag = (g: Mini): string => { g.said = []; g.flag.press(); return g.said.join(); };
const game = (...pieces: Piece[]): Mini => { const g = new Mini(level(...pieces)); g.play(5); return g; };

describe('the practice flag', () => {
  it('stands where the player stood, and a restart leads there, again and again', () => {
    const g = game(at('hazard.sawtrack', 12, 8));
    g.play(8, keys({ right: true }));
    const x = g.world.player.x, saw = JSON.stringify(g.world.pieces[0]!.state);
    expect(pressFlag(g)).toBe('Practice flag');
    expect(g.practising, 'this run began at the start').toBe(false);
    for (let i = 0; i < 3; i++) {
      g.play(60 + i * 17, keys({ right: true, jump: true }));
      g.restart();
      expect(g.world.player).toMatchObject({ x, vx: 0, vy: 0, grounded: true, dead: false, jumpHeld: true });
      expect(JSON.stringify(g.world.pieces[0]!.state), 'every blade is back where it was').toBe(saw);
      expect(g.practising).toBe(true);
    }
  });
  it('is taken away with the same key, and a run that began there starts over', () => {
    const g = game();
    g.play(8, keys({ right: true }));
    pressFlag(g);
    g.restart();
    expect(pressFlag(g)).toBe('Now for real');
    expect(g).toMatchObject({ from: null, practising: false, restarts: 1 });
    expect(g.world.player.x).toBe(createWorld(level()).player.x);
  });
  it('taken away without having been used, it costs nothing', () => {
    const g = game();
    g.play(8, keys({ right: true }));
    const { x } = g.world.player;
    pressFlag(g);
    expect(pressFlag(g)).toBe('Flag taken away');
    expect(g).toMatchObject({ from: null, practising: false, restarts: 0 });
    expect(g.world.player.x).toBe(x);
  });
  it('moves along when it is put down somewhere else', () => {
    const g = game();
    pressFlag(g);
    g.play(25, keys({ right: true }));
    g.play(10);
    expect(pressFlag(g)).toBe('Flag moved');
    expect(g.from!.player.x).toBe(g.world.player.x);
  });
  it('needs a place to stand', () => {
    const jumping = game();
    jumping.play(8, keys({ jump: true }));
    expect(pressFlag(jumping)).toBe('No safe place');
    const crumbling = game(at('platform.crumble', 1, 10, { cols: 3 }));
    crumbling.world.player.y = (10 + TOP) * 16 - 14; crumbling.world.player.vy = 0;
    crumbling.play(3);
    expect(crumbling.world.player.grounded).toBe(true);
    expect(momentOf(crumbling.world)).toBeNull();
    expect(jumping.from).toBeNull();
  });
  it('not under something that is about to come down, and a shield is no excuse', () => {
    // it comes down on the very spot where the player stands
    const g = game(at('hazard.crusher', 1, 8));
    let safe = 0, unsafe = 0;
    while (!g.world.player.dead) { if (momentOf(g.world)) safe++; else unsafe++; g.play(1); }
    expect([safe > 0, unsafe > 0]).toEqual([true, true]);
    const w = createWorld(level(at('power.shield', 1, 12), at('hazard.spikes', 1, 12)));
    for (let t = 0; t < 3; t++) stepWorld(w, keys());
    expect(w.player.dead).toBe(false);
    expect(momentOf(w)).toBeNull();
  });
  it('is fine on a platform that moves', () => {
    const g = game(at('platform.moving', 1, 10, { cols: 3 }));
    g.world.player.y = (10 + TOP) * 16 - 14; g.world.player.vy = 0;
    g.play(20);
    const piece = g.world.player.groundPiece;
    expect(piece).toBe(1);
    pressFlag(g);
    g.play(90);
    g.restart(); g.play(30);
    expect(g.world.player).toMatchObject({ grounded: true, groundPiece: piece });
  });
  it('brings back what the player carried', () => {
    const g = game(at('power.jetpack', 1, 12));
    pressFlag(g);
    g.play(60, keys({ jump: true }));
    g.play(1); g.play(60, keys({ jump: true }));
    const left = g.world.player.powerLeft;
    g.restart();
    expect(g.world.player.powerLeft).toBeGreaterThan(left);
  });
  it('changes nothing about the run it was put down in', () => {
    const g = game(at('hazard.sawtrack', 12, 8)), plain = game(at('hazard.sawtrack', 12, 8));
    g.play(8, keys({ right: true })); plain.play(8, keys({ right: true }));
    pressFlag(g);
    g.play(30, keys({ right: true })); plain.play(30, keys({ right: true }));
    expect(g.world.player).toEqual(plain.world.player);
    expect(g.world.pieces.map(p => p.state)).toEqual(plain.world.pieces.map(p => p.state));
  });
  it('does nothing in debug mode, in a break, or for somebody who is dead', () => {
    const g = game();
    for (const off of [{ mode: 'edit' }, { mode: 'play', paused: true }, { paused: false, status: 'dead' }] as const) {
      Object.assign(g, off);
      expect(pressFlag(g)).toBe('');
      expect(g.from).toBeNull();
    }
  });
  it('makes clear what counts', () => {
    const g = game(), spot = { x: 0, y: 0 }, win = { type: 'finish', ...spot } as const, fall = { type: 'die', cause: 'void', ...spot } as const;
    const seen = () => [isPractice(g, win), isPractice(g, fall)];
    expect(seen()).toEqual([false, false]);
    pressFlag(g);
    expect(seen(), 'this run began at the start, so it can still be won').toEqual([false, true]);
    g.said = []; g.tell(win);
    expect(g.said).toEqual([]);
    g.restart();
    expect(seen()).toEqual([true, true]);
    expect(isPractice(g, { type: 'jump', ...spot })).toBe(false);
    g.tell(win);
    expect(g.said).toEqual(['That was practice']);
    pressFlag(g);
    expect(seen()).toEqual([false, false]);
  });
});
