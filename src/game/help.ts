import type { EvolveOptions } from '../generator';
import type { Level } from '../core/types';
import { changes } from './rounds';
import type { Twist } from './twist';

/** One way to go on after getting stuck. */
export interface Way {
  kind: 'help' | 'other' | 'none';
  level: Level;
  difficulty: number;
  twist: Twist | null;
}
export type Help = NonNullable<EvolveOptions['help']>;

/** Seconds of each try in which one is told that there is a choice. */
export const TOLD = 3;

/** Which kind of help this was: something to stand on, or less that hurts. Null: nothing has changed. */
export function kindOf(before: Level, after: Level): Help | null {
  const { added, removed } = changes(before, after);
  if (added.some(p => p.origin === 'helper')) return 'support';
  return removed.length ? 'less' : added.length ? 'support' : null;
}
export const otherKind = (kind: Help): Help => (kind === 'support' ? 'less' : 'support');

/**
 * Help has come, and it can be another one, or none. Whoever just goes on
 * playing has the first of these ways, and nothing asks them anything.
 */
export class Offer {
  private ways: Way[];
  private at = 0;

  constructor(help: Way, none: Way) { this.ways = [help, none]; }

  get now(): Way { return this.ways[this.at]!; }
  get next(): Way { return this.ways[(this.at + 1) % this.ways.length]!; }
  /** The level as it was before any help. */
  get without(): Level { return this.ways.at(-1)!.level; }
  /** Straight to one of them. Null when there is no such way, or it is this one already. */
  pick(kind: Way['kind']): Way | null {
    const i = this.ways.findIndex(w => w.kind === kind);
    if (i < 0 || i === this.at) return null;
    this.at = i;
    return this.now;
  }
  has(kind: Way['kind']): boolean { return this.ways.some(w => w.kind === kind); }
  turn(): Way { this.at = (this.at + 1) % this.ways.length; return this.now; }

  /** The other kind of help is ready. It may turn out to be the same. */
  add(other: Way): void {
    const same = ({ level }: Way) => { const { added, removed } = changes(level, other.level); return !added.length && !removed.length; };
    if (this.ways.length > 2 || this.ways.some(same)) return;
    this.ways.splice(1, 0, other);
    if (this.at) this.at++; // whoever has said no still says no
  }

  /** What the key would do next. */
  get question(): string { return { help: 'help after all', other: 'other help', none: 'no, thanks' }[this.next.kind]; }
}
