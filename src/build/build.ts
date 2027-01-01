import { PLAYER_H, TILE } from '../core/constants';
import type { InputFrame, Level, Piece, Vec, View } from '../core/types';
import { drawGrid } from '../editor/overlay';
import { COLOR } from '../design/palette';
import { inHand } from '../game/controls';
import { changes } from '../game/rounds';
import type { BuildPad, Direction } from '../motion/gamepad';
import { landsOn } from '../sim/swap';
import { drawFirst, drawHand, drawIdea, drawIdeas, drawShelf, HIGH, sign, spotAt, type Look, type Spot } from './draw';
import { Hand } from './hand';
import { Ideas, words, type Kind } from './ideas';
import type { Site } from './level';

/** The game, as far as building needs it. */
export interface BuildGame extends Site {
  paused: boolean;
  readonly bottom: number;
  /** Whatever was held before does not count any more: the next press does. */
  freshKeys(): void;
}

export interface BuildOptions {
  /** The types one may place, in their order. */
  shelf(): readonly string[];
  /** Work out one idea. null = there is none. */
  idea(level: Level, kind: Kind, falls: readonly Vec[]): Promise<Level | null>;
  /** Where the player fell on this level. */
  falls(): readonly Vec[];
  /** Is this a good moment? Gets the game ready for it, for example after a fall. */
  begin(): boolean;
  /** Building is over. `changed`: the level is another one now. `idea`: what is new in it, if that was an idea of the engine. */
  onDone(changed: boolean, idea?: Piece[]): void;
  /** For screen readers. */
  announce(text: string): void;
  /** In seconds. */
  now?(): number;
}

/** ideas: the engine shows what it would do. hand: the player builds. */
type Stage = 'ideas' | 'hand';

/** px/s of the hand with the stick all the way out, and how fast the panel comes up. */
const FAST = 420, UP = 7;
/** Pixels of a mouse wheel for one piece. */
const NOTCH = 40;
/** A mouse that has moved this far with the button down has dragged something. */
const DRAG = 10;

const WAYS: Record<Direction, readonly [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const STEPS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
};

/**
 * Changing the level in the middle of a run. Everything stands still, a panel
 * comes up from below, first with what the engine would do and then, if one
 * likes, with one's own pieces. Afterwards the run goes on at the same spot,
 * with the first key that moves the player.
 */
export class Build {
  readonly hand: Hand;
  readonly ideas: Ideas;
  private stage: Stage | null = null;
  /** The one that is still sinking away. */
  private last: Stage = 'ideas';
  private up = 0;
  private before: Level | null = null;
  /** Built, and the world waits for the player. */
  private waiting = false;
  /** All keys were let go since then. */
  private letGo = false;
  private shake = 0;
  private spots: Spot[] = [];
  private mouse: Vec | null = null;
  private drag: Vec | null = null;
  /** The stick or the cross is still held from before: that is not meant for building. */
  private firm = false;
  private wheeled = 0;
  private drawn = 0;
  /** Somebody builds for the very first time. */
  private first = false;

  constructor(private readonly game: BuildGame, private readonly o: BuildOptions) {
    this.hand = new Hand(game, () => o.shelf());
    this.ideas = new Ideas(async (level, kind, falls) => {
      const after = await o.idea(level, kind, falls);
      // the run goes on right here, so nothing may appear inside the player
      return after && !landsOn(game.world.player, changes(level, after).added) ? after : null;
    }, o.now);
  }

  get open(): boolean { return this.stage !== null; }
  /** Nothing moves until the player does. */
  get resting(): boolean { return this.waiting; }

  // ── Begin and end ───────────────────────────────────────────────────────
  toggle(): void { if (this.open) this.close(); else this.show(); }
  /** `first`: the very first piece. It is in the hand at once, where there is room for it, with the two keys that matter. */
  show(first: string | null = null): void {
    if (this.open) return;
    // it may still stand still from the last time. That is no reason not to open again
    const { waiting } = this;
    if (waiting) this.game.paused = this.waiting = false;
    if (!this.o.begin()) { if (waiting) this.game.paused = this.waiting = true; return; }
    const { x, y } = this.game.world.player, falls = this.o.falls();
    this.game.paused = true;
    this.before = this.game.level;
    this.first = first !== null;
    if (first !== null) {
      const ahead = Math.sign(this.game.level.goal.col * TILE - x) || 1;
      this.enter('hand');
      // a jump away, on the way to the flag, and never behind the panel
      this.hand.point({ x: x + ahead * 5 * TILE, y: y - TILE });
      this.hand.offer(first, this.game.bottom - HIGH.hand - TILE);
      return;
    }
    this.enter('ideas');
    this.o.announce('Building. The engine shows its ideas');
    void this.ideas.ask(this.game.level, falls.length ? falls : [{ x, y }]);
  }
  private enter(stage: Stage): void {
    this.stage = this.last = stage;
    this.firm = true;
    this.drag = null;
    if (stage !== 'hand') return;
    this.ideas.forget();
    this.hand.begin(inHand.pad === null && this.mouse ? this.mouse : undefined);
    this.o.announce('Your own pieces');
  }
  /** Go on. `rest`: with the first key that moves the player, and not right away. */
  close(rest = true, idea?: Piece[]): void {
    if (!this.open) return;
    if (this.stage === 'hand') this.hand.end();
    this.ideas.forget();
    this.stage = null;
    const changed = this.before !== this.game.level;
    this.before = null;
    this.waiting = rest;
    this.letGo = false;
    if (!rest) this.game.paused = false;
    this.o.onDone(changed, idea);
  }
  /** Something else has the game now: another level, the menu. */
  stop(): void {
    if (this.open) this.close(false); else if (this.waiting) this.game.paused = false;
    this.waiting = false;
  }
  /** While the world waits: does the player want to go on? Once per picture. */
  wake(input: InputFrame): void {
    if (!this.waiting) return;
    const any = input.left || input.right || input.up || input.down || input.jump;
    if (!any) { this.letGo = true; return; }
    if (!this.letGo) return;
    this.waiting = false;
    this.game.freshKeys();
    this.game.paused = false;
  }

  // ── What one can do ─────────────────────────────────────────────────────
  private take(): void {
    const { idea } = this.ideas;
    if (!idea || this.ideas.slipped) { this.enter('hand'); return; }
    this.game.swap(idea.level);
    this.o.announce(words(idea).join(' '));
    this.close(true, idea.added);
  }
  private done(what: unknown): void { this.shake = what ? 0 : 1; }
  private act(): void { this.done(this.hand.act()); }
  private away(): void { this.done(this.hand.away()); }

  // ── Keyboard ────────────────────────────────────────────────────────────
  /** True: the key was for building. */
  key(code: string, repeat = false): boolean {
    if (!this.open) return false;
    if (code === 'Tab' || code === 'Escape') { if (!repeat) this.close(); return true; }
    const step = STEPS[code], enter = code === 'Space' || code === 'Enter';
    if (this.stage === 'ideas') {
      if (step?.[0]) this.ideas.pick(step[0]);
      else if (step && step[1] < 0 && !repeat) this.enter('hand');
      else if (enter && !repeat) this.take();
      return true;
    }
    const { hand } = this;
    if (step) hand.step(...step);
    else if (code === 'KeyQ') hand.pick(-1);
    else if (code === 'KeyE') hand.pick(1);
    else if (code === 'KeyR') hand.turn();
    else if (code === 'KeyZ') hand.undo();
    else if (repeat) return true;
    else if (enter) this.act();
    else if (code === 'KeyX' || code === 'Backspace' || code === 'Delete') this.away();
    return true;
  }

  // ── Gamepad ─────────────────────────────────────────────────────────────
  /** The right stick says where, the left one or the cross says which piece. */
  pad({ pressed, ways, cross, stick, turn }: BuildPad, dt: number): void {
    if (!this.open) return;
    if (pressed.includes('back') || pressed.includes('start')) { this.close(); return; }
    // whoever was just running, or came here with the cross, has to let go first
    if (this.firm) { this.firm = cross || !!stick.x || !!stick.y; ways = []; stick = { x: 0, y: 0 }; }
    const side = (list: readonly string[], less: readonly string[], more: readonly string[]) => list.filter(p => more.includes(p)).length - list.filter(p => less.includes(p)).length;
    const other = side(pressed, ['l1', 'l2'], ['r1', 'r2']);
    if (this.stage === 'ideas') {
      const by = other + side(ways, ['left'], ['right']);
      if (by) this.ideas.pick(by);
      if (pressed.includes('ok')) this.take(); else if (ways.includes('up')) this.enter('hand');
      return;
    }
    const { hand } = this;
    if (other) hand.pick(other);
    // the cross goes from tile to tile, the stick anywhere
    if (cross) for (const way of ways) hand.step(...WAYS[way]);
    else if (stick.x || stick.y) hand.point({ x: hand.at.x + stick.x * FAST * dt, y: hand.at.y + stick.y * FAST * dt });
    if (turn) hand.turn(turn);
    if (pressed.includes('top')) hand.undo();
    if (pressed.includes('ok')) this.act(); else if (pressed.includes('left')) this.away();
  }

  // ── Mouse ───────────────────────────────────────────────────────────────
  private get top(): number { return Math.round(this.game.bottom - HIGH[this.stage ?? this.last] * this.up); }
  move(at: Vec | null): void {
    this.mouse = at;
    if (!at || !this.open) return;
    if (this.stage === 'hand') { this.hand.point(at); return; }
    const spot = at.y >= this.top ? spotAt(this.spots, at.x) : null;
    if (spot) this.ideas.choose(spot.index);
  }
  down(at: Vec, right = false): void {
    if (this.waiting && !right) { this.waiting = false; this.game.freshKeys(); this.game.paused = false; return; }
    if (!this.open) return;
    this.move(at);
    const low = at.y >= this.top, spot = low ? spotAt(this.spots, at.x) : null;
    if (this.stage === 'ideas') {
      if (spot) this.take(); else if (!low) this.enter('hand');
      return;
    }
    const { hand } = this;
    if (low) {
      if (hand.carries) this.away();
      else if (spot && !right) { hand.choose(spot.index); this.drag = at; }
      return;
    }
    if (right) { this.away(); return; }
    const did = hand.act();
    this.done(did);
    if (did === 'took') this.drag = at;
  }
  /** Dragging works as well as one click after the other. */
  let(at: Vec): void {
    const { drag, hand } = this;
    this.drag = null;
    if (!drag || this.stage !== 'hand' || Math.hypot(at.x - drag.x, at.y - drag.y) < DRAG) return;
    this.move(at);
    if (at.y >= this.top) { if (hand.carries) this.away(); return; }
    if (hand.carries || !hand.under) this.act();
  }
  wheel(by: number): void {
    if (this.stage !== 'hand') return;
    this.wheeled += by;
    if (Math.abs(this.wheeled) < NOTCH) return;
    this.hand.pick(Math.sign(this.wheeled));
    this.wheeled = 0;
  }

  // ── The picture ─────────────────────────────────────────────────────────
  draw(g: CanvasRenderingContext2D, view: View): void {
    const now = performance.now() / 1000, dt = Math.min(0.05, now - this.drawn), { game, hand, stage } = this, pad = inHand.pad;
    this.drawn = now;
    // the panel gets out of the way when the hand goes down there. A mouse has to be able to reach it
    const under = stage === 'hand' && pad !== null && hand.at.y > game.bottom - HIGH.hand - 8;
    this.up = Math.max(0, Math.min(1, view.calm ? +(this.open && !under) : this.up + (this.open && !under ? dt : -dt) * UP));
    this.shake = Math.max(0, this.shake - dt * 4);
    if (this.waiting) this.drawGoOn(g);
    if (!this.open && !this.up) return;
    // the game stands still, but pieces that are not there yet move
    const look: Look = { view: { ...view, time: now }, dt, level: game.level, top: this.top, bottom: game.bottom, pad, shake: view.calm ? 0 : this.shake };
    if (stage === 'hand') {
      drawGrid(g);
      if (pad !== null || hand.at.y < this.top || hand.carries) drawHand(g, hand, look);
    }
    if (stage === 'ideas') drawIdea(g, this.ideas, look);
    if (stage && this.first) drawFirst(g, game.level !== this.before, pad);
    this.spots = (stage ?? this.last) === 'ideas' ? drawIdeas(g, this.ideas, look) : drawShelf(g, hand, this.o.shelf(), look);
  }
  private drawGoOn(g: CanvasRenderingContext2D): void {
    const { x, y } = this.game.world.player, over = y - 34;
    sign(g, 'Go on', x + 5, over < 4 ? y + PLAYER_H + 8 : over, COLOR.ink);
  }
}
