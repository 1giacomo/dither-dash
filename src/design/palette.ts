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
  // Only for characters. Measured on all twelve maps: each one keeps its distance from
  // the skies, the ground, danger red and goal gold. Yellow, orange and warm pink cannot.
  blue: '#3d78ff', blueShade: '#2340b0',
  mint: '#20f4bb', mintShade: '#12806c',
  violet: '#b274ff', violetShade: '#7d4bd8',
  pink: '#e135f0', pinkShade: '#8c1c9e',
  green: '#35dc4a', greenShade: '#14803a',
  aqua: '#19e2ff', aquaShade: '#0f7ea6',
  indigo: '#6a3dff', indigoShade: '#4a2ad0',
} as const;
export type ColorName = keyof typeof COLOR;

/** "#rrggbb" → [r, g, b] */
export const rgb = (hex: string): [number, number, number] =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
