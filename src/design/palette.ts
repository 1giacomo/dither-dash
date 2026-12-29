/**
 * The colors that mean the same in every world: danger, goal, machines, the
 * characters, and the panels. The world's own colors are in theme.ts.
 */
export const COLOR = {
  night: '#12080f',     // the void, and the base of every background
  plum: '#6f2650',      // background shapes
  crimson: '#b3263a',   // shadow side of ground and hazards
  red: '#ee4427',       // hazards
  orange: '#fd8322',    // ground and platforms
  gold: '#fdcb55',      // edges you can stand on, the goal, highlights
  ink: '#fbe9d2',       // text, sparks, the hottest pixels
  dim: '#c9a99f',       // quiet text
  panel: '#1f111b',     // panels
  line: '#4a2b3c',      // hairlines
  power: '#4df0d2',     // power-ups: lying there, in use, and how much is left. Nothing else
  powerShade: '#14807e',
  // The six in the game, in natural colors. Their dark rim keeps them readable where the sky or the ground comes close.
  fox: '#ec7430', foxShade: '#8a3418',
  moss: '#7cb342', mossShade: '#3f6b24',
  bat: '#b58f7c', batShade: '#785a4e',
  radio: '#4f97d6', radioShade: '#28548c',
  puffer: '#d2b04a', pufferShade: '#80602a',
  tiger: '#ff9d3a', tigerShade: '#c4601c',
  // Neon, for the drafts in src/characters/cast that are not in the game
  mint: '#10f5bd', mintShade: '#0f806b',
  blue: '#1482ff', blueShade: '#1646b4',
  green: '#3cd214', greenShade: '#1b7a24',
  violet: '#a03cff', violetShade: '#6722c8',
  pink: '#ff28e1', pinkShade: '#a0148f',
  lilac: '#b496ff', lilacShade: '#6f55c8',
} as const;
export type ColorName = keyof typeof COLOR;

/** "#rrggbb" → [r, g, b] */
export const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
