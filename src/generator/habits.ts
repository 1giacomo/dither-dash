import type { Level } from '../core/types';
import type { Way } from './block';
import { stepsOfIce } from './ice';
import { isOver, over } from './over';
import { track } from './solve';
import { unpack } from './tape';
import { isSky } from './theme';
import { lengthOf, sameWay } from './ways';

/** A shortcut is this much shorter than what the engine had in mind. */
const SHORTER = 0.85;

/** The sky closes after this many wins over the top, out of so many. Once it is open again, it stays open for a while. */
const OFTEN = 3, OF = 5, REST = 5;

/**
 * Remembers how the player gets through one scenario. Going the same way once
 * more is a habit, and going around the interesting part is a shortcut. Both
 * are worth an answer. So is flying over everything, but only now and then.
 */
export class Habits {
  private taken: Way[] = [];
  /** Went over the top, newest last. This one is about the player, so it outlives the scenario. */
  private flown: boolean[] = [];
  /** Wins until the sky may close again. */
  private rest = 0;

  /** The player made it. Says what the engine should think about this way. */
  won(way: Way, level: Level): 'over' | 'again' | 'shortcut' | null {
    const closed = level.pieces.some(isSky), high = !closed && isOver(over(level, way.path));
    this.flown = closed ? [] : [...this.flown, high].slice(-OF);
    this.rest = closed ? REST : Math.max(0, this.rest - 1);
    const due = high && !this.rest && this.flown.filter(f => f).length >= OFTEN;
    const again = this.taken.some(w => sameWay(w.path, way.path));
    this.taken = [...this.taken, way].slice(-6);
    if (due) return 'over';
    if (again) return 'again';
    // a way over frozen hazards is meant to be found: it gets an answer the second time
    if (!level.proof || (way.keys && stepsOfIce(level, unpack(way.keys)).size)) return null;
    const plan = track(level, unpack(level.proof));
    return !sameWay(plan, way.path) && lengthOf(way.path) < SHORTER * lengthOf(plan) ? 'shortcut' : null;
  }
  /** Another scenario. */
  forget(): void { this.taken = []; }
}
