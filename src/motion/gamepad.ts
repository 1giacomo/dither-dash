import type { InputFrame } from '../core/types';
import type { PadKind } from '../design/caps';

/** The parts of the browser's gamepad that are used here. */
export interface PadState {
  id: string;
  index: number;
  /** "standard": the buttons are where the list below says. */
  mapping: string;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** Where buttons are, not what is printed on them. The numbers are those of the standard layout. */
const BUTTONS = { bottom: 0, right: 1, left: 2, top: 3, l1: 4, r1: 5, l2: 6, r2: 7, select: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, west: 14, east: 15 } as const;
type Button = keyof typeof BUTTONS;
const NAMES = Object.keys(BUTTONS) as Button[];

const JUMP: readonly Button[] = ['bottom'];
/** Next to jump, so one thumb does both, and at the back for everybody else. */
const RUN: readonly Button[] = ['left', 'right', 'l1', 'r1', 'l2', 'r2'];

const CROSS: readonly Button[] = ['up', 'down', 'west', 'east'];

export type Direction = 'left' | 'right' | 'up' | 'down';
/** Something for menus: a direction, or a button that was just pressed. */
export type PadPress = Direction | 'ok' | 'back' | 'start' | 'select' | 'l2' | 'r2' | 'l3' | 'r3';
/** Only while playing. The right stick moves nobody: up = dance, any other way = the next small gesture. */
export type PadPlay = 'dance' | 'gesture' | 'again' | 'build' | 'yes' | 'shuffle' | 'flag';
/** One thumb does everything while playing: jump, rush, and from the start again on top. The d-pad moves nobody: each way does something of its own. */
const PLAY: Partial<Record<Button, PadPlay>> = { top: 'again', up: 'build', west: 'yes', east: 'shuffle', down: 'flag' };

/** What the edit mode asks for: buttons by where they are, and both sticks. */
export interface BuildPad {
  /** Went down since the last time. ok and back are where this kind of gamepad has them. */
  pressed: readonly (Button | 'ok' | 'back')[];
  /** The left stick or the cross, again and again while it is held. */
  ways: readonly Direction[];
  /** Is it the cross? It goes step by step. */
  cross: boolean;
  /** The left stick's way, −1 … 1: slow and exact near the middle, fast at the edge. */
  stick: { x: number; y: number };
  /** The right stick was pushed to one side just now: −1 or 1. */
  turn: -1 | 0 | 1;
}
/** The part of a stick's way that does nothing while building, and how much slower it is near the middle. */
const DEAD = 0.2, FINE = 1.8;

/**
 * How far the stick has to go to count, and how far back until it no longer
 * does. In between nothing changes, so a trembling thumb does not flicker, and
 * a stick that springs back past the middle does not turn the player around.
 */
const ON = 0.4, OFF = 0.28;
/** The same for pointing down. It drops the player through platforms, so running with the stick a bit low must not do it. */
const DOWN_ON = 0.55, DOWN_OFF = 0.42;
/** The right stick has to be pushed on purpose, and come back before it counts again. */
const FLICK_ON = 0.65, FLICK_OFF = 0.3;
/** ms until a held direction moves on in a menu, and between the steps after that. */
const FIRST_REPEAT = 380, NEXT_REPEAT = 110;
/** A press that began and ended between two reads still counts, unless it is older than this. */
const TAP_MS = 120;
/** After this many ms without a read the game was not listening, for example after a death. */
const PAUSE_MS = 400;
/** In menus, how much further the stick has to point another way before that way counts. */
const CLEARLY = 1.4;

/** One gamepad, and what is remembered about it. */
class Pad {
  readonly held = new Set<Button>();
  /** Held since before it counts: has to be let go first. */
  readonly stale = new Set<Button>();
  /** An axis says nothing until it was seen near the middle: some devices rest at the end of theirs. */
  private rested = [false, false];
  /** Where the stick points: −1, 0 or 1. */
  stick = 0;
  low = false;
  /** For menus: one of four ways. */
  aim: Direction | null = null;
  /** The right stick was near the middle since the last time it counted. */
  private ready = false;
  /** Where the left stick is, for building. */
  push = { x: 0, y: 0 };
  /** The right stick was pushed to this side, and nobody has asked yet. */
  turn: -1 | 0 | 1 = 0;

  constructor(state: PadState) {
    // Unknown devices may have buttons that are always on. On real gamepads the very first press should count.
    if (state.mapping !== 'standard') for (const b of NAMES) if (isOn(state, b)) this.stale.add(b);
  }

  /** Takes in how things are now. Returns the buttons that went down. */
  update(state: PadState): Button[] {
    const pressed: Button[] = [];
    for (const b of NAMES) {
      const on = isOn(state, b);
      if (!on) { this.held.delete(b); this.stale.delete(b); } else if (!this.held.has(b) && !this.stale.has(b)) { this.held.add(b); pressed.push(b); }
    }
    const [x, y] = [0, 1].map(i => {
      const v = state.axes[i] ?? 0;
      if (Math.abs(v) < OFF) this.rested[i] = true;
      return this.rested[i] ? v : 0;
    }) as [number, number];
    this.push = eased(x, y);
    const stick = Math.abs(x) > (Math.sign(x) === this.stick ? OFF : ON) ? Math.sign(x) : 0;
    this.stick = stick;
    this.low = this.low ? y > DOWN_OFF && y > 0.8 * Math.abs(x) : y > DOWN_ON && y > Math.abs(x);
    const flat = Math.abs(x) * (this.aim === 'left' || this.aim === 'right' ? CLEARLY : 1) >= Math.abs(y) * (this.aim === 'up' || this.aim === 'down' ? CLEARLY : 1);
    this.aim = this.held.has('up') ? 'up' : this.held.has('down') ? 'down' : this.held.has('west') ? 'left' : this.held.has('east') ? 'right'
      : Math.max(Math.abs(x), Math.abs(y)) < (this.aim ? OFF : ON) ? null
      : flat ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
    return pressed;
  }

  /** The right stick was pushed just now. Only where it is known to be: on other devices these axes may be triggers. */
  flick(state: PadState): PadPlay | null {
    if (state.mapping !== 'standard') return null;
    const [x, y] = [state.axes[2] ?? 0, state.axes[3] ?? 0], far = Math.hypot(x, y);
    if (far < FLICK_OFF) this.ready = true;
    if (!this.ready || far < FLICK_ON) return null;
    this.ready = false;
    this.turn = Math.abs(x) > Math.abs(y) ? (x < 0 ? -1 : 1) : 0;
    return y < 0 && -y > Math.abs(x) ? 'dance' : 'gesture';
  }

  /** As if nobody touched it. What is held has to be let go first, but a stick that is pushed goes on working afterwards. */
  rest(): void {
    for (const b of this.held) this.stale.add(b);
    this.held.clear();
    this.stick = 0; this.low = false; this.aim = null;
    this.ready = false;
    this.push = { x: 0, y: 0 };
    this.turn = 0;
  }

  has(any: readonly Button[]): boolean { return any.some(b => this.held.has(b)); }
  get busy(): boolean { return this.held.size > 0 || this.stick !== 0 || this.low || this.aim !== null; }
}

/** A stick's way without the part near the middle, and slower there. */
function eased(x: number, y: number): { x: number; y: number } {
  const far = Math.hypot(x, y), push = far < DEAD ? 0 : ((Math.min(1, far) - DEAD) / (1 - DEAD)) ** FINE / far;
  return { x: x * push, y: y * push };
}

const isOn = (state: PadState, b: Button): boolean => {
  const button = state.buttons[BUTTONS[b]];
  return !!button && (button.pressed || button.value > 0.5);
};

/** Null while another window is in front: the gamepad may be meant for that one. */
function fromBrowser(): readonly (PadState | null)[] | null {
  if (!document.hasFocus()) return null;
  // not every page may ask
  try { return navigator.getGamepads?.() ?? []; } catch { return []; }
}

export interface GamepadOptions {
  /** A gamepad is being used. Gets its name. */
  onUse?(id: string): void;
  /** The one that was being used is gone. */
  onLost?(): void;
  source?: () => readonly (PadState | null)[] | null;
}

/**
 * All connected gamepads. The one that was used last plays. Browsers only tell
 * how things are and not what happened, so it has to be asked again and again.
 */
export class Gamepads {
  private pads = new Map<number, Pad>();
  private active: Pad | null = null;
  private presses: (PadPress | PadPlay)[] = [];
  /** The same presses by where the buttons are. */
  private parts: (Button | 'ok' | 'back')[] = [];
  private jumped = false;
  /** When jump was pressed, until a read has seen it. */
  private tap = -Infinity;
  /** Jump was pressed on a second button while the first was still down. */
  private again = false;
  private lastRead = -Infinity;
  private aim: { way: Direction | null; next: number } = { way: null, next: 0 };

  constructor(private options: GamepadOptions = {}) {}

  /** What is on right now, for one tick. */
  read(): InputFrame {
    this.look();
    const pad = this.active, dir = pad?.stick ?? 0, now = performance.now();
    // the last jump ended long ago: a moment without would make a held button look like a new press
    if (now - this.lastRead > PAUSE_MS) this.again = false;
    this.lastRead = now;
    const jump = !this.again && (!!pad?.has(JUMP) || now - this.tap < TAP_MS);
    // after a moment without it, the second press is still to come
    if (!this.again) this.tap = -Infinity;
    this.again = false;
    this.jumped = jump;
    return { left: dir < 0, right: dir > 0, up: false, down: !!pad?.low, jump, run: !!pad?.has(RUN) };
  }

  /** What was pressed since the last time: for menus, and what else there is to do while playing. A direction that is held comes again and again. */
  pressed(): (PadPress | PadPlay)[] {
    this.look();
    const now = performance.now(), way = this.active?.aim ?? null, out = this.presses;
    this.presses = []; this.parts = [];
    if (way !== this.aim.way) {
      this.aim = { way, next: now + FIRST_REPEAT };
      if (way) out.push(way);
    } else if (way && now >= this.aim.next) {
      this.aim.next = now + NEXT_REPEAT;
      out.push(way);
    }
    return out;
  }

  /** Instead of `pressed`, while somebody builds. */
  building(): BuildPad {
    this.look();
    const pressed = this.parts, ways = this.pressed().filter(p => p === 'left' || p === 'right' || p === 'up' || p === 'down'), pad = this.active, turn = pad?.turn ?? 0;
    if (pad) pad.turn = 0;
    return { pressed, ways, cross: !!pad?.has(CROSS), stick: pad?.push ?? { x: 0, y: 0 }, turn };
  }

  /** Is the button for this still down? For what depends on how long it is held. */
  holds(what: PadPlay): boolean { return NAMES.some(b => PLAY[b] === what && !!this.active?.held.has(b)); }

  /**
   * A menu opens or closes. The press that did it is no jump, and the way the
   * player was running does not move anything in the menu. Walking and running
   * go on.
   */
  release(): void {
    this.look();
    for (const pad of this.pads.values()) for (const b of JUMP) if (pad.held.delete(b)) pad.stale.add(b);
    this.presses = []; this.parts = [];
    this.jumped = this.again = false;
    this.tap = -Infinity;
    this.aim = { way: this.active?.aim ?? null, next: Infinity };
  }

  private look(): void {
    const states = (this.options.source ?? fromBrowser)(), there = new Set<number>();
    if (!states) {
      for (const pad of this.pads.values()) pad.rest();
      this.presses = []; this.parts = [];
      return;
    }
    for (const state of states) {
      if (!state) continue;
      there.add(state.index);
      let pad = this.pads.get(state.index);
      if (!pad) this.pads.set(state.index, pad = new Pad(state));
      const wasBusy = pad.busy, pressed = pad.update(state), flick = pad.flick(state);
      if (flick) this.presses.push(flick);
      if (flick || (pad.busy && (!this.active || pressed.length || !wasBusy))) {
        this.active = pad;
        this.options.onUse?.(state.id);
      }
      if (pressed.some(b => JUMP.includes(b))) { this.tap = performance.now(); this.again ||= this.jumped; }
      if (!pressed.length) continue;
      const { ok, back } = labels(state.id);
      for (const b of pressed) {
        this.parts.push(b, ...(b === ok ? ['ok'] as const : b === back ? ['back'] as const : []));
        const play = PLAY[b];
        if (play) this.presses.push(play);
        if (b === ok) this.presses.push('ok');
        else if (b === back) this.presses.push('back');
        else if (b === 'start' || b === 'select' || b === 'l2' || b === 'r2' || b === 'l3' || b === 'r3') this.presses.push(b);
      }
    }
    for (const index of this.pads.keys()) if (!there.has(index)) {
      const lost = this.active === this.pads.get(index);
      this.pads.delete(index);
      if (lost) { this.active = null; this.options.onLost?.(); }
    }
  }
}

/** Which signs are printed on this gamepad. The pictures of them are in src/design/caps.ts. */
export function padKind(id: string): PadKind {
  if (/054c|dualsense|dualshock|playstation|sony/i.test(id)) return /0ce6|0df2|dualsense/i.test(id) ? 'dualsense' : 'dualshock';
  return /057e|nintendo|joy-con|switch/i.test(id) ? 'nintendo' : 'xbox';
}

interface Labels { jump: string; run: string; select: string; start: string; ok: Button; back: Button }
/** What is printed on the buttons of this kind of gamepad, and which of them mean yes and back there. */
export function labels(id: string): Labels {
  const kind = padKind(id);
  if (kind === 'dualsense' || kind === 'dualshock') return { jump: '✕', run: '□ or R2', select: kind === 'dualsense' ? 'Create' : 'Share', start: 'Options', ok: 'bottom', back: 'right' };
  if (kind === 'nintendo') return { jump: 'B', run: 'Y or ZR', select: '−', start: '+', ok: 'right', back: 'bottom' };
  return { jump: 'A', run: 'X or RT', select: 'View', start: 'Menu', ok: 'bottom', back: 'right' };
}
