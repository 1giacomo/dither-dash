import type { Level, Piece, Vec } from '../core/types';
import { changes } from '../game/rounds';
import { pieceDef } from '../pieces';

/** One thing the engine would do to help. */
export interface Idea { level: Level; added: Piece[]; removed: Piece[] }

/** How many there are, and in which order it is asked for them: something to stand on, or less that hurts. */
const MOST = 3, KINDS = ['support', 'less', 'support', 'less'] as const;
/** Seconds somebody needs to see that another card is chosen now. */
const SLIP = 0.35;
export type Kind = (typeof KINDS)[number];

const place = (p: Piece): unknown => [p.type, p.col, p.row, p.cols, p.rows];
const same = (a: Idea, b: Idea): boolean =>
  JSON.stringify([a.added.map(place), a.removed.map(place)]) === JSON.stringify([b.added.map(place), b.removed.map(place)]);

/**
 * What the engine would change right now. Up to three ideas, one after the other
 * as they are found, and after them always "build it yourself".
 */
export class Ideas {
  list: Idea[] = [];
  /** More may still come. */
  busy = false;
  /** The chosen one. After the last idea: building. */
  index = 0;
  private turn = 0;
  private chosen = false;
  /** When the first one came. */
  private came = -Infinity;

  /** `make` works one out. null = there is nothing to improve. */
  constructor(private readonly make: (level: Level, kind: Kind, falls: readonly Vec[]) => Promise<Level | null>, private readonly now: () => number = () => performance.now() / 1000) {}

  /** `falls`: where the player had trouble on this level, or where they are. */
  async ask(level: Level, falls: readonly Vec[]): Promise<void> {
    const turn = ++this.turn;
    this.list = []; this.index = 0; this.busy = true; this.chosen = false;
    for (const kind of KINDS) {
      if (this.list.length >= MOST) break;
      const after = await this.make(level, kind, falls).catch(() => null);
      if (turn !== this.turn) return;
      if (!after) continue;
      const idea = { level: after, ...changes(level, after) };
      if (!idea.added.length && !idea.removed.length || this.list.some(i => same(i, idea))) continue;
      // whoever is already on their way to building stays there
      if (this.chosen && this.building) this.index++;
      if (!this.list.length) this.came = this.now();
      this.list.push(idea);
    }
    this.busy = false;
  }
  /** Nobody looks at them any more. */
  forget(): void { this.turn++; this.busy = false; }

  /** The first idea has only just taken the place of "build it yourself": a press right now was still meant for that. */
  get slipped(): boolean { return !this.chosen && this.now() - this.came < SLIP; }
  get building(): boolean { return this.index >= this.list.length; }
  /** null = build it yourself. */
  get idea(): Idea | null { return this.list[this.index] ?? null; }
  pick(by: number): void { this.choose(this.index + by); }
  choose(index: number): void {
    const n = this.list.length + 1;
    this.index = ((index % n) + n) % n;
    this.chosen = true;
  }
}

/** An idea in two short lines. */
export function words({ added, removed }: Pick<Idea, 'added' | 'removed'>): [what: string, piece: string] {
  // the whole truth, but a card is not wide
  const name = (list: Piece[], short = false) => {
    const all = list.map(p => pieceDef(p.type).name), rest = all.length - 1;
    if (!rest) return all[0]!;
    if (all.every(n => n === all[0])) return `${all.length} x ${all[0]}`;
    return `${all[0]} and ${rest === 1 && !short ? all[1] : `${rest} more`}`;
  };
  if (added.length && removed.length) return ['Swap', `${name(removed, true)} for ${name(added, true)}`];
  return added.length ? ['Add', name(added)] : ['Take away', name(removed)];
}
