import { hasPiece } from '../pieces';
import { load, save } from './storage';

/** How rare a piece is. The stronger, the rarer. */
export type PieceRarity = 'common' | 'odd' | 'rare';

/** What everybody may place from the beginning. */
export const FIRST_PIECES: readonly string[] = ['gadget.trampoline', 'block.single'];

/**
 * Everything else has to be won first: see golden.ts. No hazards, none of the
 * maps' own machines, and nothing that closes the sky.
 */
export const PIECES_TO_WIN: Readonly<Record<PieceRarity, readonly string[]>> = {
  /** To stand on, more or less reliable. */
  common: [
    'platform.plain', 'block.steps', 'block.wall', 'block.crate', 'platform.lift', 'platform.moving', 'platform.crumble',
    'gadget.conveyor', 'gadget.ice',
  ],
  /** They change how one gets through a level. */
  odd: [
    'platform.falling', 'platform.swing', 'platform.spinner', 'platform.wheel', 'platform.flip', 'platform.blink', 'platform.swap',
    'gadget.sticky', 'gadget.booster', 'gadget.fan', 'gadget.feather', 'gadget.refresher', 'power.airjump', 'power.glider', 'power.slow',
  ],
  /** They get one through almost anything. */
  rare: ['gadget.portal', 'gadget.blackhole', 'power.dash', 'power.blink', 'power.shield', 'power.freeze', 'power.jetpack', 'power.star'],
};

/** Pieces that belong together, 4 or 5 of a kind. */
export const PIECE_SETS: readonly { id: string; name: string; types: readonly string[] }[] = [
  { id: 'blocks', name: 'Blocks', types: ['block.single', 'platform.plain', 'block.steps', 'block.wall', 'block.crate'] },
  { id: 'floors', name: 'Floors', types: ['gadget.trampoline', 'gadget.conveyor', 'gadget.ice', 'gadget.sticky', 'gadget.booster'] },
  { id: 'rides', name: 'Rides', types: ['platform.moving', 'platform.lift', 'platform.swing', 'platform.spinner', 'platform.wheel'] },
  { id: 'tricks', name: 'Not to be trusted', types: ['platform.crumble', 'platform.falling', 'platform.flip', 'platform.blink', 'platform.swap'] },
  { id: 'air', name: 'In the air', types: ['gadget.fan', 'gadget.feather', 'gadget.refresher', 'gadget.portal', 'gadget.blackhole'] },
  { id: 'wings', name: 'Wings', types: ['power.airjump', 'power.glider', 'power.dash', 'power.blink', 'power.jetpack'] },
  { id: 'luck', name: 'Lucky charms', types: ['power.slow', 'power.shield', 'power.freeze', 'power.star'] },
];

const FIRST: ReadonlySet<string> = new Set(FIRST_PIECES);
const LOCKED: readonly string[] = [...PIECES_TO_WIN.common, ...PIECES_TO_WIN.odd, ...PIECES_TO_WIN.rare];
/** How rare a piece is. Undefined: everybody has it, or nobody can. */
export const pieceRarityOf = (type: string): PieceRarity | undefined =>
  (Object.keys(PIECES_TO_WIN) as PieceRarity[]).find(r => PIECES_TO_WIN[r].includes(type));

/** The pieces one may place while editing: the first two, and everything won since. Built like roster.ts. */
export class Stock {
  /** Every piece one can have, from common to rare. */
  readonly all: readonly string[] = [...FIRST_PIECES, ...LOCKED].filter(hasPiece);
  /** Types that were won, in that order. */
  private won: string[] = [];
  private readonly listeners = new Set<() => void>();

  /** `won`: what was remembered. Anything can be in there. */
  constructor(won?: unknown, private readonly keep: (won: string[]) => void = () => {}) {
    if (Array.isArray(won)) this.won = this.missingFrom([]).filter(type => won.includes(type)).sort((a, b) => won.indexOf(a) - won.indexOf(b));
  }
  private missingFrom(won: readonly string[]): string[] { return this.all.filter(type => !FIRST.has(type) && !won.includes(type)); }

  has(type: string): boolean { return FIRST.has(type) || this.won.includes(type); }
  /** Types one may place: the first ones, then the others in the order in which they were won. */
  mine(): string[] { return [...FIRST_PIECES, ...this.won]; }
  /** What there still is to win. */
  missing(): string[] { return this.missingFrom(this.won); }
  /** One more is yours. False if it is already, or if there is no such piece to be had. */
  unlock(type: string): boolean {
    if (this.has(type) || !this.all.includes(type)) return false;
    this.change([...this.won, type]);
    return true;
  }
  /** For trying things out: all of them, … */
  everything(): void { this.change([...this.won, ...this.missing()]); }
  /** … and only the first ones again. */
  nothing(): void { this.change([]); }

  /** Something was won. Returns a function that stops listening. */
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
