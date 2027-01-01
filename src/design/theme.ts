import { COLOR } from './palette';

/** What the ground and the platforms are made of. Decides their texture, not only their color. */
export type Material = 'rock' | 'sandstone' | 'tile' | 'wood' | 'cloud' | 'brick' | 'metal' | 'candy' | 'window' | 'plaster' | 'fabric';

/**
 * The look of one map: its world has its own colors, everything that matters
 * for playing does not. Hazards are always red with near-white tips, the goal
 * is always gold, and the player always has a dark outline.
 */
export interface Theme {
  id: string;
  material: Material;
  /** Colors of the backdrop, from the emptiest to the most striking. At least three. May be bright. */
  sky: readonly [string, string, string, ...string[]];
  /** 2 px on top of everything you can stand on. The strongest contrast to the sky. */
  edge: string;
  /** The body below it, from lit to shadow. */
  light: string; mid: string; dark: string;
  /** Inside big masses of ground, and gaps in textures. */
  deep: string;
  /** Tracks, chains, wires and other quiet things that must still be seen against the sky. */
  line: string;
  /** Dark rim around pieces and characters. Hardly shows on dark skies, saves them on bright ones. */
  outline: string;
  /** The deadly void, and the sparks at its edge. */
  void: string; voidSpark: string;
}

/** The dithered sunset everything started with. */
export const SUNSET: Theme = {
  id: 'sunset', material: 'rock',
  sky: [COLOR.night, COLOR.plum, COLOR.crimson],
  edge: COLOR.gold, light: COLOR.orange, mid: COLOR.red, dark: COLOR.crimson, deep: COLOR.plum,
  line: COLOR.dim, outline: COLOR.night, void: COLOR.night, voidSpark: COLOR.red,
};

/**
 * The theme of the level that is being drawn. Read it while drawing (`T.edge`),
 * never at the top of a file: it changes with the map. For drawing only.
 */
export let T: Theme = SUNSET;
export function setTheme(theme: Theme): void { T = theme; }

/** Draw something small in another theme, for previews. */
export function withTheme<R>(theme: Theme, draw: () => R): R {
  const before = T;
  T = theme;
  try { return draw(); } finally { T = before; }
}
