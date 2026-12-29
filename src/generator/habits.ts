import type { Level } from '../core/types';
import type { Way } from './block';
import { track } from './solve';
import { unpack } from './tape';
import { lengthOf, sameWay } from './ways';

/** A shortcut is this much shorter than what the engine had in mind. */
const SHORTER = 0.85;

/**
 * Remembers how the player gets through one scenario. Going the same way once
 * more is a habit, and going around the interesting part is a shortcut. Both
 * are worth an answer.
 */
export class Habits {
  private taken: Way[] = [];

  /** The player made it. Says what the engine should think about this way. */
  won(way: Way, level: Level): 'again' | 'shortcut' | null {
    const again = this.taken.some(w => sameWay(w.path, way.path));
    this.taken = [...this.taken, way].slice(-6);
    if (again) return 'again';
    if (!level.proof) return null;
    const plan = track(level, unpack(level.proof));
    return !sameWay(plan, way.path) && lengthOf(way.path) < SHORTER * lengthOf(plan) ? 'shortcut' : null;
  }
  /** Another scenario. */
  forget(): void { this.taken = []; }
}
