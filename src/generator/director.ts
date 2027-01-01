import type { Vec } from '../core/types';

/** Watches how the player does and decides how hard the next scenario should be. */
export interface Advice {
  difficulty: number;
  /** harder: add to this scenario. easier: help with it. keep: same scenario again. */
  next: 'harder' | 'easier' | 'keep';
  /** After a win: this scenario has been seen enough, time for a new one. */
  fresh: boolean;
}

/** The first of these many deaths change nothing. After that help comes, and keeps coming. */
const PATIENCE = 4, MORE_HELP = 3;
/** Nobody sees the same scenario more often than this. */
const MOST = 10;
/**
 * Seconds before it is time for another one, falls included: in all rounds of
 * this scenario together, and in the last one alone. Quick levels stay for 6 to
 * 10 rounds, long ones for a few, and one that was a fight is over once it is won.
 */
const TOGETHER = 150, ALONE = 75;
/** No single win or death moves the difficulty further than this. */
const LEAP = 0.12;

/**
 * Aims for "hard but possible": a few deaths before each win. Clean wins push
 * the difficulty up quickly, struggles bring it down, and in between it stays.
 */
export class Director {
  /** Where the player died since the last win or change. For `evolve`. */
  deaths: Vec[] = [];
  private lost = 0;
  private helped = 0;
  private rounds = 0;
  /** Seconds spent on this scenario. */
  private spent = 0;
  /** Clean wins in a row. */
  private streak = 0;

  constructor(public difficulty = 0.2) {}

  /** `seconds`: since this version of the level came, with every fall. `par`: seconds a good run takes, if known (`solve(level).inputs.length / 60`). */
  won(seconds: number, par = 0): Advice {
    const lost = this.lost, slow = par > 0 && seconds > par * 4;
    this.streak = lost === 0 && !slow ? this.streak + 1 : 0;
    // 0 deaths: a big step. 3: a small one. 6 or more: it is hard enough.
    let change = lost === 0 ? 0.07 + 0.02 * Math.min(2, this.streak - 1) : lost <= 5 ? 0.06 - 0.01 * lost : 0;
    if (slow) change = Math.min(change, 0.02);
    this.rounds++;
    this.spent += seconds;
    const fresh = this.rounds >= MOST || this.spent >= TOGETHER || seconds >= ALONE || lost > 10;
    this.forget();
    if (fresh) this.rounds = this.spent = 0;
    return this.advise(change, 'harder', fresh);
  }

  /** `at`: where it happened, from the "die" event. */
  died(at?: Vec): Advice {
    this.lost++;
    this.streak = 0;
    if (at) this.deaths = [...this.deaths, { x: at.x, y: at.y }].slice(-12);
    const due = this.lost >= PATIENCE && (this.lost - PATIENCE) % MORE_HELP === 0;
    if (!due) return this.advise(0, 'keep', false);
    this.helped++;
    // the longer it goes on, the more it gives way
    return this.advise(-0.03 - 0.015 * Math.min(4, this.helped), 'easier', false);
  }

  /** A new scenario began for another reason, such as the player asking for one. */
  restart(): void { this.rounds = this.spent = 0; this.forget(); }

  /** Call after the level changed: old deaths say nothing about the new one. */
  changed(): void { this.deaths = []; }

  private forget(): void { this.lost = this.helped = 0; this.deaths = []; }

  private advise(change: number, next: Advice['next'], fresh: boolean): Advice {
    const by = Math.max(-LEAP, Math.min(LEAP, change));
    this.difficulty = Math.max(0, Math.min(1, Math.round((this.difficulty + by) * 1000) / 1000));
    return { difficulty: this.difficulty, next, fresh };
  }
}
