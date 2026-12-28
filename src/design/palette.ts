/**
 * The colors that mean the same in every world: danger, goal, machines, the
 * three characters, and the panels. The world's own colors are in theme.ts.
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
  // cool colours are reserved for the three characters
  blue: '#5b8cff', blueShade: '#2743b8',
  mint: '#3df0c0', mintShade: '#14806e',
  violet: '#c69bff', violetShade: '#6a3fc4',
} as const;
export type ColorName = keyof typeof COLOR;

/** "#rrggbb" → [r, g, b] */
export const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
