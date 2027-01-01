import type { PadPress } from '../motion/gamepad';

/**
 * What a way to play does while it is on. There is only one for the moment,
 * Infinite (`Start`), so main.ts talks to that directly. The story still speaks
 * this language, for the day it comes back. See docs/modes.md.
 */
export interface Mode {
  /** Takes over the game. Goes on where it was left. */
  enter(): void;
  /** Lets go: nothing it was preparing may still arrive, and nothing it draws may stay. */
  leave(): void;
  /** R, or Y on a gamepad: this level from the start. */
  restart(): void;
  /** N: another level, where that is not for `Hold` to say. */
  skip?(): void | Promise<void>;
  /** A key was pressed, or is still held (`e.repeat`). True = the mode used it, so nothing else may happen. Asked before all others, but never while a menu or debug mode is open. */
  key?(e: KeyboardEvent): boolean;
  /** The same for a gamepad. */
  press?(what: PadPress): boolean;
  /** Shows something of its own, like a board. The level behind it stands still. */
  readonly still?: boolean;
  /** Resolves when the level that is being prepared has arrived. null = none is on its way. */
  readonly pending: Promise<void> | null;
}
