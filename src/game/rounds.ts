import { STEP } from '../core/constants';
import type { Level, Piece, Vec } from '../core/types';
import type { Way } from '../generator/block';
import { Director } from '../generator/director';
import { Habits } from '../generator/habits';
import { unpack } from '../generator/tape';
import { pieceDef } from '../pieces';

export interface Next {
  /** same: once more. harder / easier: change this scenario. new: a different one. */
  level: 'same' | 'harder' | 'easier' | 'new';
  difficulty: number;
  /** The player went this way once too often, or around the interesting part: the engine should close it. */
  close?: Way;
  why?: 'over' | 'again' | 'shortcut';
  /** They keep flying over everything: the engine should close the sky. */
  sky?: boolean;
  /** How the player got through: new trouble belongs there. */
  went?: Way;
  /** Further than in any run before, for the first time in this one. */
  record?: boolean;
}

/** Where a run stands. */
export interface Standing {
  round: number;
  /** The furthest round of all runs. */
  best: number;
  /** This run is the furthest one, and it has been celebrated. */
  record: boolean;
  difficulty: number;
}
/** Where a new run begins, for somebody whose best is this. */
export const START = 0.2;
export const newRun = (best = 1): Standing => ({ round: 1, best, record: false, difficulty: START });

/** Seconds a run is thought to take when the level doesn't say. */
const USUAL = 8;

/** How far this run has come, and what should come next. Knows nothing about the screen. */
export class Rounds {
  round = 1;
  best = 1;
  record = false;
  /** Deaths in this round, and since the beginning. */
  deaths = 0;
  totalDeaths = 0;

  private habits = new Habits();

  constructor(private director = new Director(START)) {}

  /** Another run, or the one from last time. */
  begin({ round, best, record, difficulty }: Standing): void {
    this.round = round; this.best = Math.max(best, round); this.record = record;
    this.deaths = this.totalDeaths = 0;
    this.habits.forget();
    this.director = new Director(difficulty);
  }
  get standing(): Standing { return { round: this.round, best: this.best, record: this.record, difficulty: this.difficulty }; }

  /** One round further. Says so when it is a new record. Whoever has never played has none to break. */
  private further(): { record?: boolean } {
    this.round++;
    this.deaths = 0;
    if (this.round <= this.best) return {};
    const news = !this.record && this.best > 1;
    this.record = true;
    this.best = this.round;
    return news ? { record: true } : {};
  }

  get difficulty(): number { return this.director.difficulty; }
  /** Where the player died on this level, so help can be put in the right place. */
  get deathSpots(): readonly Vec[] { return this.director.deaths; }

  /**
   * @param edited Levels changed by hand stay as they are: the player is testing something.
   * @param run How the player got through, and through what.
   */
  won(seconds: number, edited = false, run?: { way: Way; level: Level }): Next {
    if (edited) return { level: 'same', difficulty: this.difficulty };
    const { difficulty, fresh } = this.director.won(seconds);
    const record = this.further();
    const why = run && this.habits.won(run.way, run.level);
    if (fresh) this.habits.forget();
    return fresh ? { level: 'new', difficulty, ...record } : { level: 'harder', difficulty, ...record, ...(run ? { went: run.way } : {}), ...(why ? { close: run.way, why, sky: why === 'over' } : {}) };
  }
  /** A lesson is a round like any other, but says nothing about how hard the levels should be. */
  learned(): Next {
    this.director.restart();
    return { level: 'new', difficulty: this.difficulty, ...this.further() };
  }

  died(at: Vec, edited = false): Next {
    this.deaths++;
    this.totalDeaths++;
    if (edited) return { level: 'same', difficulty: this.difficulty };
    const { difficulty, next } = this.director.died(at);
    return { level: next === 'easier' ? 'easier' : 'same', difficulty };
  }

  /** The player asked for another scenario. */
  skipped(): void {
    this.deaths = 0;
    this.habits.forget();
    this.director.restart();
  }
  /** Rounds this scenario will probably stay, this one included. See director.ts. */
  get left(): number { return this.director.left; }
  /** This level comes now. How long it stays depends on how long the engine's own run through it is. */
  expects(level: Level): void { this.director.expects(level.proof ? unpack(level.proof).length * STEP : USUAL); }
  /** It stays for exactly this many more rounds, because there is something to win. Until then, or until `release`. */
  hold(rounds: number): void { this.director.hold(rounds); }
  release(): void { this.director.release(); }
  /** Another kind of help, or none: the difficulty is the one that belongs to it. */
  chose(difficulty: number): void { this.director.difficulty = difficulty; this.director.changed(); }
  /** The level looks different now. */
  changed(): void { this.director.changed(); }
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
export function describeChange(before: Level, after: Level, direction: 'harder' | 'easier', why?: Next['why']): string {
  const sky = (l: Level) => l.pieces.some(p => pieceDef(p.type).sky);
  if (sky(before) !== sky(after)) return sky(after) ? 'No way over the top' : 'The sky is open again';
  if ((after.closed ?? 0) > (before.closed ?? 0)) return why === 'shortcut' ? 'Shortcut closed' : 'Same way again? Closed';
  const { added: all, removed } = changes(before, after);
  // a power-up that only moved a little is still the same one
  const added = all.filter(p => p.rounds === undefined || !before.pieces.some(q => q.id === p.id && q.type === p.type));
  const names = (list: Piece[]) => [...new Set(list.map(p => pieceDef(p.type).name))].slice(0, 2).join(' and ');
  if (added.length) return `${direction === 'harder' ? 'New' : 'Some help'}: ${names(added)}`;
  if (removed.length) return `${direction === 'harder' ? 'Gone:' : 'Some help: no more'} ${names(removed)}`;
  return direction === 'harder' ? 'Once more' : 'Try again';
}
