/** The whole level is always in view: 48 × 24 tiles of 16 px. Everything is in these pixels. */
export const TILE = 16;
export const COLS = 48;
export const ROWS = 24;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;

/** The simulation always advances by exactly this much, whatever the display does. */
export const STEP = 1 / 60;

/** Player's collision box. Drawings may be a little bigger. */
export const PLAYER_W = 10;
export const PLAYER_H = 14;
