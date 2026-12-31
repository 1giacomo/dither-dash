import { randomSeed } from '../core/rng';
import type { Level } from '../core/types';
import { generateAhead, generateAsync } from '../generator';
import { MAPS, mapById } from '../maps';

/** What one can ask for: new pieces in the same map, or another map. */
export type Wish = 'pieces' | 'map';

/** Levels of each kind that lie ready, so that a second press right after the first does not have to wait either. */
const EACH = 2;
/** They are mostly needed after a win or two, so they are a bit harder. */
const LATER = 0.1;
/** How far off the difficulty may be until a better one is built, and how far at most when it is needed right now. */
const CLOSE_ENOUGH = 0.15, AT_MOST = 0.3;

interface Item { world: string; difficulty: number; level: Promise<Level>; ready: boolean }

/**
 * Levels that were built while the player was busy with another one. Building
 * takes longer than one likes to wait. One is built at a time, in the worker for
 * things that can wait, so nothing there has to queue behind all of them.
 */
export class Ahead {
  private items: Item[] = [];
  /** Where the player is. '' = nobody plays. */
  private world = '';
  /** Where they were before that. */
  private left = '';
  private difficulty = 0;
  private busy = false;

  /** The player is on this map now, and that good. */
  fill(world: string, difficulty: number): void {
    // nobody wants to be sent right back to where they came from
    if (world !== this.world) {
      this.items = this.items.filter(i => i.world !== this.world);
      this.left = this.world;
    }
    this.world = world;
    this.difficulty = difficulty;
    void this.build();
  }
  /** Nobody plays any more. */
  clear(): void { this.items = []; this.world = this.left = ''; }

  /** One of these, there at once if it lies ready. Then `fill` again. */
  take(wish: Wish, world: string, difficulty: number): Promise<Level> {
    const now = () => generateAsync({ map: mapById(wish === 'pieces' ? world : this.elsewhere(world)), seed: randomSeed(), difficulty });
    const best = this.kind(wish, world).filter(i => off(i, difficulty) <= AT_MOST).sort((a, b) => +b.ready - +a.ready || off(a, difficulty) - off(b, difficulty))[0];
    if (!best) return now();
    this.items = this.items.filter(i => i !== best);
    return best.level.catch(now);
  }

  private kind(wish: Wish, world = this.world): Item[] { return this.items.filter(i => (i.world === world) === (wish === 'pieces')); }
  /** Any other map. Not the one before, and not one that lies ready. */
  private elsewhere(world: string): string {
    const others = MAPS.filter(m => m.id !== world && m.id !== this.left), fresh = others.filter(m => !this.items.some(i => i.world === m.id)), from = fresh.length ? fresh : others;
    return (from[Math.floor(Math.random() * from.length)] ?? MAPS[0]!).id;
  }
  /** The map of what is missing most. One of each kind comes before a second one. */
  private missing(): string | null {
    if (!this.world) return null;
    for (let n = 1; n <= EACH; n++) for (const wish of ['pieces', 'map'] as const) {
      if (this.kind(wish).filter(i => off(i, this.difficulty) <= CLOSE_ENOUGH).length < n) return wish === 'pieces' ? this.world : this.elsewhere(this.world);
    }
    return null;
  }

  private async build(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    for (let world = this.missing(); world !== null; world = this.missing()) {
      const difficulty = later(this.difficulty), item: Item = { world, difficulty, ready: false, level: generateAhead({ map: mapById(world), seed: randomSeed(), difficulty }) };
      this.items.push(item);
      try { await item.level; } catch { this.items = this.items.filter(i => i !== item); break; } // then it gets built when somebody needs it
      item.ready = true;
      // the ones that don't fit so well any more were good enough until now
      for (const wish of ['pieces', 'map'] as const) {
        const extra = this.kind(wish).sort((a, b) => off(a, this.difficulty) - off(b, this.difficulty)).slice(EACH);
        this.items = this.items.filter(i => !extra.includes(i));
      }
    }
    this.busy = false;
  }
}

const later = (difficulty: number): number => Math.min(1, difficulty + LATER);
/** How far from what this difficulty needs. */
const off = (item: Item, difficulty: number): number => Math.abs(item.difficulty - later(difficulty));
