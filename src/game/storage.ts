import type { StorySaved } from './story/progress';

/** Small things worth remembering between visits. Works without storage too (private windows). */
const KEY = 'dither-dash';
export interface Saved {
  character?: string;
  /** From the days with more than one way to play: which one was played last. Somebody has been here, no more. */
  mode?: string;
  /** Characters that have joined, by id. See roster.ts. */
  met?: string[];
  /** Pieces that have come, by type. See stock.ts. */
  pieces?: string[];
  /** When the next stranger turns up, and how. See encounters/often.ts. */
  meeting?: unknown;
  // every way to play keeps what it needs in one field of its own
  /** The run of Infinite, to go on with. See run.ts. */
  infinite?: unknown;
  /** They know the practice flag: the game has put one down for them, or they did. See stumbles.ts. */
  flag?: boolean;
  /** What has been won, and how often. See prizes.ts. */
  prizes?: Partial<Record<string, number>>;
  /** Stays as it is until the story comes back. */
  story?: StorySaved;
}

export function load(): Saved {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch { return {}; }
}
export function save(change: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...change })); } catch { /* not remembered, that's all */ }
}
