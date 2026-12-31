import { ticksOf, type Run, type Stage } from './stage';

/** The best time there is, and whose it is. */
export interface Best { who: string; ticks: number }

/**
 * Where best times come from. `best` answers at once with what is known: records
 * from the internet would keep what they fetched last, and ask again behind the scenes.
 */
export interface Records {
  best(stage: Stage): Best;
  /** Somebody beat the level, and the run counts. */
  ran(stage: Stage, run: Run): void;
}

/** There is no server yet: the engine's best run comes with the game, and whoever is faster has the record. */
export class LocalRecords implements Records {
  constructor(private mine: (stage: Stage) => Run | null) {}
  best(stage: Stage): Best {
    const engine = ticksOf(stage.level.proof ?? []), mine = this.mine(stage);
    return mine && (!engine || mine.ticks < engine) ? { who: 'You', ticks: mine.ticks } : { who: 'Dither', ticks: engine };
  }
  // nobody to tell: `mine` already knows
  ran(): void {}
}
