import type { Level, Vec } from '../core/types';
import { changes } from './rounds';

/** A level with some help in it, and how hard it is then. */
export interface Helped { level: Level; difficulty: number }

/** Falls that are remembered: where the help belongs. */
const FALLS = 12;

/**
 * Help comes only to whoever wants it. After some falls it is offered, once, and
 * by then it has been worked out: one key, and it is there. Doing nothing is a
 * no, and after a clear no it is not there any more until it is due again.
 * Whoever has taken some can ask for more right away.
 */
export class Help {
  private ready: Helped | null = null;
  /** The level that `ready` belongs to. */
  private from: Level | null = null;
  private due = false;
  private taken = 0;
  private no = false;
  /** How much easier each help makes it. */
  private step = 0;
  private falls: readonly Vec[] = [];
  private turn = 0;
  /** How often it was offered, in all levels together. Tells a new offer from the one before. */
  times = 0;

  /** `waited`: the player is told as soon as it is there. Otherwise nobody may ever ask for it. */
  constructor(private make: (level: Level, difficulty: number, falls: readonly Vec[], waited: boolean) => Promise<Level>) {}

  /** The player falls and falls. `falls`: where, since the last time. */
  offer(level: Level, from: number, to: number, falls: readonly Vec[]): void {
    this.due = true;
    this.times++;
    this.step = from - to;
    this.falls = [...this.falls, ...falls].slice(-FALLS);
    // what was offered before can still be taken until this is there
    this.prepare(level, to, true);
  }
  private prepare(level: Level, difficulty: number, waited: boolean): void {
    const turn = ++this.turn;
    this.make(level, difficulty, this.falls, waited).then(helped => {
      const { added, removed } = changes(level, helped);
      if (turn === this.turn && added.length + removed.length) { this.ready = { level: helped, difficulty }; this.from = level; }
    }, error => { if (waited) console.error(error); });
  }

  /** There is help, and it is time to say so. */
  get offered(): boolean { return this.due && this.ready !== null; }
  /** There was some, and nobody wanted any. */
  get refused(): boolean { return (this.offered || this.no) && !this.taken; }
  /** Some has been taken already. */
  get again(): boolean { return this.taken > 0; }

  /** Where the player fell, as far as help was offered for it. */
  get fallen(): readonly Vec[] { return this.falls; }
  /** Is it about this level? Somebody may have changed it since. */
  suits(level: Level): boolean { return this.ready !== null && this.from === level; }
  /** Yes. null = there is none, or not yet. */
  take(): Helped | null {
    const { ready } = this;
    if (!ready) return null;
    this.ready = null;
    this.due = false;
    this.taken++;
    this.prepare(ready.level, Math.max(0, ready.difficulty - this.step), false);
    return ready;
  }

  /** No: nothing more about it until help is due again. */
  refuse(): void {
    this.turn++;
    this.ready = null;
    this.due = false;
    this.no = true;
  }

  /** Another level: nothing of this is about that one. */
  clear(): void {
    this.turn++;
    this.ready = this.from = null;
    this.due = this.no = false;
    this.taken = this.step = 0;
    this.falls = [];
  }
}
