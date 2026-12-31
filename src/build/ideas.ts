import type { Level, Piece, Vec } from '../core/types';
import { changes } from '../game/rounds';
import { pieceDef } from '../pieces';

/** One thing the engine would do to help. */
export interface Idea { level: Level; added: Piece[]; removed: Piece[] }

/** How many there are, and in which order it is asked for them: something to stand on, or less that hurts. */
const MOST = 3, KINDS = ['support', 'less', 'support', 'less'] as const;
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

  /** `make` works one out. null = there is nothing to improve. */
  constructor(private readonly make: (level: Level, kind: Kind, falls: readonly Vec[]) => Promise<Level | null>) {}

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
      this.list.push(idea);
    }
    this.busy = false;
  }
  /** Nobody looks at them any more. */
  forget(): void { this.turn++; this.busy = false; }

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
  const name = (list: Piece[]) => pieceDef(list[0]!.type).name;
  return added.length && removed.length ? ['Swap', `${name(removed)} for ${name(added)}`] : added.length ? ['Add', name(added)] : ['Take away', name(removed)];
}
