import type { Vec, World } from '../../core/types';
import { Ghost } from './ghost';
import { limitOf, medalFor, nextMedal, type Medal } from './medals';
import { ticksOf, type Run, type Stage } from './stage';

export interface Result {
  ticks: number;
  /** null = a win without a medal, or a run that does not count. */
  medal: Medal | null;
  /** The best run until now. */
  before: Run | null;
  /** Faster than ever before. */
  better: boolean;
  /** False with practice help or in debug mode. */
  counts: boolean;
}

/** One level, tried again and again: the clock, the ghost, and what a win is worth. Knows nothing about the screen. */
export class Race {
  /** Halfway through: ticks behind your best run, negative = ahead, and when that was. */
  split: { behind: number; tick: number } | null = null;
  result: Result | null = null;
  ghost: Ghost | null;
  private world: World | null = null;
  private last: Vec = { x: 0, y: 0 };
  private come = 0;
  private counts = true;
  /** Ticks of the engine's best run. */
  readonly par: number;

  constructor(readonly stage: Stage, private best: Run | null) {
    this.par = ticksOf(stage.level.proof ?? []);
    this.ghost = Ghost.of(stage.level, best);
  }

  get mine(): Run | null { return this.best; }
  /** What to go for next: the next medal, and how many ticks it allows. null once it is gold. */
  get goal(): { medal: Medal; ticks: number } | null {
    const next = nextMedal(this.best && medalFor(this.best.ticks, this.par));
    return next && { medal: next, ticks: limitOf(next, this.par) };
  }

  /** Call this for every picture. A new world means a new try. `fair`: nothing makes it easier right now. */
  watch(world: World, fair: boolean): void {
    const { player: p, tick } = world;
    if (world !== this.world) {
      this.world = world;
      this.split = this.result = null;
      this.come = 0;
      this.counts = true;
      this.last = { x: p.x, y: p.y };
    }
    this.counts &&= fair;
    if (this.result || p.dead) return;
    this.come += Math.hypot(p.x - this.last.x, p.y - this.last.y);
    this.last = { x: p.x, y: p.y };
    if (this.split || !this.ghost || p.finished) return;
    const behind = this.ghost.behind(tick, p, this.come);
    if (behind !== null) this.split = { behind, tick };
  }

  /** You made it. `run` as the game recorded it. */
  won(run: Run, fair: boolean): Result {
    const before = this.best, counts = this.counts && fair, better = counts && (!before || run.ticks < before.ticks);
    this.result = { ticks: run.ticks, medal: counts ? medalFor(run.ticks, this.par) : null, before, better, counts };
    if (better) {
      this.best = run;
      // from the next try on: this time the old one is still on its way
      this.next = run;
    }
    return this.result;
  }
  private next: Run | null = null;
  /** A new try is about to begin: the ghost becomes the newest best run. */
  again(): void {
    if (!this.next) return;
    this.ghost = Ghost.of(this.stage.level, this.next);
    this.next = null;
  }
}
