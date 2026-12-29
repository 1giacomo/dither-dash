import type { CharacterDef } from '../core/types';
import { CHARACTERS, STARTERS } from '../characters';
import { load, save } from './storage';

const FIRST: ReadonlySet<string> = new Set(STARTERS.map(c => c.id));

/** Whom one can play as: the starters, and everybody who has joined since. */
export class Roster {
  /** Everybody there is, from common to rare. */
  readonly all: readonly CharacterDef[] = CHARACTERS;
  /** Ids of those who joined, in that order. */
  private joined: string[] = [];
  private readonly listeners = new Set<() => void>();

  /** `joined`: what was remembered. Anything can be in there. */
  constructor(joined?: unknown, private readonly keep: (joined: string[]) => void = () => {}) {
    if (Array.isArray(joined)) this.joined = this.strangers().filter(id => joined.includes(id)).sort((a, b) => joined.indexOf(a) - joined.indexOf(b));
  }
  private strangers(): string[] { return this.all.map(c => c.id).filter(id => !FIRST.has(id)); }

  has(id: string): boolean { return FIRST.has(id) || this.joined.includes(id); }
  /** The starters, then the others in the order in which they joined. */
  mine(): CharacterDef[] {
    const find = (id: string) => this.all.find(c => c.id === id)!;
    return [...STARTERS.map(c => find(c.id)), ...this.joined.map(find)];
  }
  /** Somebody joins. False if they are here already, or if there is nobody of that name. */
  unlock(id: string): boolean {
    if (this.has(id) || !this.all.some(c => c.id === id)) return false;
    this.change([...this.joined, id]);
    return true;
  }
  /** For trying things out: all of them, … */
  everybody(): void { this.change([...this.joined, ...this.strangers().filter(id => !this.joined.includes(id))]); }
  /** … and only the starters again. */
  nobody(): void { this.change([]); }

  /** Somebody joined or left. Returns a function that stops listening. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private change(joined: string[]): void {
    this.joined = joined;
    this.keep(joined);
    for (const listener of this.listeners) listener();
  }
}

export const roster = new Roster(load().met, met => save({ met }));
