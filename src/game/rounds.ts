import type { Level, Piece } from '../core/types';
import { Director } from '../generator/director';
import { pieceDef } from '../pieces';

/** After this many wins in one scenario it has given what it had: move on to another. */
export const WINS_PER_SCENARIO = 4;

export interface Next {
  /** same: once more. harder / easier: change this scenario. new: a different one. */
  level: 'same' | 'harder' | 'easier' | 'new';
  difficulty: number;
}

/** The score of one sitting, and what should come next. Knows nothing about the screen. */
export class Rounds {
  round = 1;
  /** Deaths in this round, and since the beginning. */
  deaths = 0;
  totalDeaths = 0;
  /** Where the player died in this round, so help can be put in the right place. */
  deathSpots: { x: number; y: number }[] = [];
  private winsHere = 0;

  constructor(private director = new Director()) {}

  get difficulty(): number { return this.director.difficulty; }

  /** @param edited Levels changed by hand stay as they are: the player is testing something. */
  won(seconds: number, edited = false): Next {
    if (edited) return { level: 'same', difficulty: this.difficulty };
    const { difficulty } = this.director.won(seconds);
    this.round++;
    this.clearDeaths();
    this.winsHere++;
    if (this.winsHere < WINS_PER_SCENARIO) return { level: 'harder', difficulty };
    this.winsHere = 0;
    return { level: 'new', difficulty };
  }

  died(at: { x: number; y: number }, edited = false): Next {
    this.deaths++;
    this.totalDeaths++;
    this.deathSpots.push(at);
    if (edited) return { level: 'same', difficulty: this.difficulty };
    const { difficulty, next } = this.director.died();
    return { level: next === 'easier' ? 'easier' : 'same', difficulty };
  }

  /** The player asked for another scenario. */
  skipped(): void {
    this.winsHere = 0;
    this.clearDeaths();
  }

  private clearDeaths(): void {
    this.deaths = 0;
    this.deathSpots = [];
  }
}

export const isEdited = (level: Level): boolean => level.pieces.some(p => p.origin === 'edited');

/** What is different between two versions of the same scenario. */
export function changes(before: Level, after: Level): { added: Piece[]; removed: Piece[] } {
  const key = (p: Piece) => JSON.stringify([p.type, p.col, p.row, p.cols, p.rows, p.rot, p.params]);
  const old = new Set(before.pieces.map(key)), now = new Set(after.pieces.map(key));
  return {
    added: after.pieces.filter(p => !old.has(key(p))),
    removed: before.pieces.filter(p => !now.has(key(p))),
  };
}

/** One short line about a change, for the message above the level. */
export function describeChange(before: Level, after: Level, direction: 'harder' | 'easier'): string {
  const { added, removed } = changes(before, after);
  const names = (list: Piece[]) => [...new Set(list.map(p => pieceDef(p.type).name))].slice(0, 2).join(' and ');
  if (added.length) return `${direction === 'harder' ? 'New' : 'Some help'}: ${names(added)}`;
  if (removed.length) return `${direction === 'harder' ? 'Gone:' : 'Some help: no more'} ${names(removed)}`;
  return direction === 'harder' ? 'Once more' : 'Try again';
}
