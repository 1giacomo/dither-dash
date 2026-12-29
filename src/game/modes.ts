/** The ways to play. The menu shows them in this order. See docs/modes.md. */
export type ModeId = 'infinite' | 'story' | 'gallery' | 'multiplayer';

export interface ModeInfo {
  id: ModeId;
  name: string;
  /** One short line for the menu. */
  text: string;
  /** Not built yet: the menu shows it, but nobody can choose it. */
  soon?: boolean;
}

export const MODES: readonly ModeInfo[] = [
  { id: 'infinite', name: 'Infinite', text: 'New levels without end. How many rounds can you do?' },
  { id: 'story', name: 'Story', text: 'A journey through every world, with medals to win.', soon: true },
  { id: 'gallery', name: 'Gallery', text: 'Build your own levels, and play those of others.', soon: true },
  { id: 'multiplayer', name: 'Multiplayer', text: 'Two to five players on one screen.', soon: true },
];

/** What a mode does while it is being played. main.ts switches between them and passes on the keys. */
export interface Mode {
  /** Takes over the game. Goes on where it was left. */
  enter(): void;
  /** Lets go: nothing it was preparing may still arrive, and nothing it draws may stay. */
  leave(): void;
  /** R, or Select on a gamepad: this level from the start. */
  restart(): void;
  /** N, or R3: another level. Left out where there is no such thing. */
  skip?(): void | Promise<void>;
  /** Resolves when the level that is being prepared has arrived. null = none is on its way. */
  readonly pending: Promise<void> | null;
}
