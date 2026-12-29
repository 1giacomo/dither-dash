import { CHARACTERS } from '../characters';
import type { CharacterDef } from '../core/types';
import { load, save } from './storage';

/** Everybody can be one of these from the first visit on. */
const STARTERS: readonly string[] = ['fib', 'moss', 'echo', 'blip', 'spike', 'raw'];

const met = new Set(load().met ?? []);
const listeners = new Set<() => void>();

/** Who the player can be: the first six, and whoever they have won since. */
export const roster = {
  /** Everybody there is, also those who still have to be found. */
  all: CHARACTERS,
  has: (id: string): boolean => STARTERS.includes(id) || met.has(id),
  mine: (): readonly CharacterDef[] => CHARACTERS.filter(c => roster.has(c.id)),
  /** False when they were there already, or nobody knows them. */
  unlock(id: string): boolean {
    if (roster.has(id) || !CHARACTERS.some(c => c.id === id)) return false;
    met.add(id);
    save({ met: [...met] });
    for (const listener of listeners) listener();
    return true;
  },
  /** Returns a function that ends it. */
  onChange(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
