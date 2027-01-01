import { hasPiece } from '../pieces';
import { load, save } from './storage';

/** What everybody may place from the beginning. */
export const FIRST_PIECES: readonly string[] = ['gadget.trampoline', 'block.single'];

/**
 * The level at which each of the others comes. Quickly at first, and the
 * strongest ones last: every 10 levels up to 50, every 25 up to 300, every 40 up
 * to 860, and the last three right before level 1000. No hazards, none of the
 * maps' own machines, and nothing that closes the sky.
 */
export const PIECE_LEVELS: Readonly<Record<string, number>> = {
  'platform.plain': 10, 'block.steps': 20, 'platform.moving': 30, 'gadget.ice': 40, 'block.wall': 50,
  'gadget.fan': 75, 'platform.lift': 100, 'gadget.conveyor': 125, 'platform.crumble': 150, 'block.crate': 175,
  'power.airjump': 200, 'gadget.sticky': 225, 'platform.swing': 250, 'platform.falling': 275, 'gadget.refresher': 300,
  'gadget.booster': 340, 'platform.spinner': 380, 'platform.blink': 420, 'gadget.feather': 460, 'power.glider': 500,
  'platform.wheel': 540, 'platform.flip': 580, 'power.slow': 620, 'platform.swap': 660, 'power.shield': 700,
  'gadget.portal': 740, 'power.dash': 780, 'gadget.blackhole': 820, 'power.blink': 860, 'power.freeze': 900,
  'power.star': 950, 'power.jetpack': 1000,
};

/** Pieces that belong together, 4 or 5 of a kind. In the order in which the first ones of them come. */
export const PIECE_SETS: readonly { id: string; name: string; types: readonly string[] }[] = [
  { id: 'blocks', name: 'Blocks', types: ['block.single', 'platform.plain', 'block.steps', 'block.wall', 'block.crate'] },
  { id: 'floors', name: 'Floors', types: ['gadget.trampoline', 'gadget.ice', 'gadget.conveyor', 'gadget.sticky', 'gadget.booster'] },
  { id: 'rides', name: 'Rides', types: ['platform.moving', 'platform.lift', 'platform.swing', 'platform.spinner', 'platform.wheel'] },
  { id: 'air', name: 'In the air', types: ['gadget.fan', 'gadget.refresher', 'gadget.feather', 'gadget.portal', 'gadget.blackhole'] },
  { id: 'tricks', name: 'Not to be trusted', types: ['platform.crumble', 'platform.falling', 'platform.blink', 'platform.flip', 'platform.swap'] },
  { id: 'wings', name: 'Wings', types: ['power.airjump', 'power.glider', 'power.dash', 'power.blink', 'power.jetpack'] },
  { id: 'luck', name: 'Lucky charms', types: ['power.slow', 'power.shield', 'power.freeze', 'power.star'] },
];

const FIRST: ReadonlySet<string> = new Set(FIRST_PIECES);
/** The level at which the next piece comes for somebody who has these. null = there is nothing left. */
export const nextPieceAt = (mine: readonly string[]): number | null =>
  Object.entries(PIECE_LEVELS).find(([type]) => !mine.includes(type) && hasPiece(type))?.[1] ?? null;

/** The pieces one may place while editing: the first two, and everything that came since. Built like roster.ts. */
export class Stock {
  /** Every piece one can have, in the order in which they come. */
  readonly all: readonly string[] = [...FIRST_PIECES, ...Object.keys(PIECE_LEVELS)].filter(hasPiece);
  /** Types that have come, in that order. */
  private won: string[] = [];
  private readonly listeners = new Set<() => void>();

  /** `won`: what was remembered. Anything can be in there. */
  constructor(won?: unknown, private readonly keep: (won: string[]) => void = () => {}) {
    if (Array.isArray(won)) this.won = this.missingFrom([]).filter(type => won.includes(type)).sort((a, b) => won.indexOf(a) - won.indexOf(b));
  }
  private missingFrom(won: readonly string[]): string[] { return this.all.filter(type => !FIRST.has(type) && !won.includes(type)); }

  has(type: string): boolean { return FIRST.has(type) || this.won.includes(type); }
  /** Types one may place: the first ones, then the others in the order in which they came. */
  mine(): string[] { return [...FIRST_PIECES, ...this.won]; }
  /** What is still to come. */
  missing(): string[] { return this.missingFrom(this.won); }
  /** Somebody got to this level, in any run. Returns what is theirs now and was not before. */
  reach(level: number): string[] {
    const news = this.missing().filter(type => PIECE_LEVELS[type]! <= level);
    if (news.length) this.change([...this.won, ...news]);
    return news;
  }
  /** For trying things out: all of them, … */
  everything(): void { this.change([...this.won, ...this.missing()]); }
  /** … and only the first ones again. */
  nothing(): void { this.change([]); }

  /** Something has come. Returns a function that stops listening. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private change(won: string[]): void {
    this.won = won;
    this.keep(won);
    for (const listener of this.listeners) listener();
  }
}

export const stock = new Stock(load().pieces, pieces => save({ pieces }));
