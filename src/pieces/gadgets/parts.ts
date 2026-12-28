import type { ParamSpec, Piece, PlayerState, Rect, Rot, Vec } from '../../core/types';
import { PLAYER_H, PLAYER_W, TILE } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import { ditherRamp } from '../../design/dither';
import { COLOR, rgb } from '../../design/palette';
import { T } from '../../design/theme';
import { TUNING } from '../../motion/tuning';

/** What the gadgets have in common: a few numbers, and how a machine looks. */

/** Where a rotation points: 0 up, 1 right, 2 down, 3 left. Same as the spikes. */
export const POINTS: readonly Vec[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];

/** Launch speed in px/s that carries the player this many tiles up. */
export const launchFor = (tiles: number): number => Math.sqrt(2 * TUNING.gravity * tiles * TILE);

export const centerOf = (p: Readonly<PlayerState>): Vec => ({ x: p.x + PLAYER_W / 2, y: p.y + PLAYER_H / 2 });

/** Left or right as a parameter: −1 or 1, nothing in between. */
export const DIRECTION: ParamSpec = { key: 'dir', label: 'Direction', min: -1, max: 1, step: 2, default: 1 };
export const direction = (p: Piece): 1 | -1 => ((p.params.dir ?? 1) < 0 ? -1 : 1);

/** Endless counting from 0 up to 1, for things that go round. */
export const loop = (n: number): number => n - Math.floor(n);

// ── Look ──────────────────────────────────────────────────────────────────

// Machines look the same in every world: gold and near-white on a dark body.
// Only what touches the sky depends on the world, so it can be seen against it.

const bright = new Map<string, boolean>();
/** Is it day in this world? */
export function brightSky(): boolean {
  const sky = T.sky[0];
  let is = bright.get(sky);
  if (is === undefined) {
    const [r, g, b] = rgb(sky);
    bright.set(sky, is = r * 0.3 + g * 0.59 + b * 0.11 > 120);
  }
  return is;
}
/** The rim of a machine: dark by day, a little lighter than the body by night. */
export const rim = (): string => (brightSky() ? T.outline : T.deep);

/** Colors for wind and other things made of air, from strong to faint. */
export const airColors = (): readonly [string, string, string, string] =>
  brightSky() ? [T.outline, T.outline, T.deep, T.line] : [COLOR.ink, COLOR.gold, COLOR.dim, T.deep];

/** The dark body of a machine. */
export function drawCase(g: CanvasRenderingContext2D, r: Rect): void {
  ditherRamp(g, r, [COLOR.line, COLOR.panel, COLOR.night]);
  g.fillStyle = rim();
  g.fillRect(r.x, r.y, 1, r.h);
  g.fillRect(r.x + r.w - 1, r.y, 1, r.h);
  g.fillRect(r.x, r.y + r.h - 1, r.w, 1);
}

/** The line that says "you can stand here", in this world's color. */
export function drawEdge(g: CanvasRenderingContext2D, r: Rect): void {
  g.fillStyle = T.edge;
  g.fillRect(r.x, r.y, r.w, 2);
}

/** A two-pixel-thick arrow head. (x, y) is its middle, `half` its height on each side. */
export function drawChevron(g: CanvasRenderingContext2D, x: number, y: number, half: number, to: Rot, color: string): void {
  const d = POINTS[to]!;
  g.fillStyle = color;
  x = Math.round(x); y = Math.round(y);
  for (let i = -half; i <= half; i++) {
    const back = Math.abs(i) - (half >> 1);
    if (d.x) g.fillRect(x - d.x * back, y + i, 2, 1);
    else g.fillRect(x + i, y - d.y * back, 1, 2);
  }
}

export function clipTo(g: CanvasRenderingContext2D, r: Rect): void {
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
}

/**
 * Turn the canvas so that drawing "up" goes where the piece points. The origin
 * becomes the middle of the piece. Whole quarter turns, so pixels stay pixels.
 * Returns the size across and along that direction.
 */
export function turnTo(g: CanvasRenderingContext2D, piece: Piece): { across: number; along: number } {
  const r = pieceRect(piece), up = POINTS[piece.rot]!;
  g.transform(-up.y, up.x, -up.x, -up.y, r.x + r.w / 2, r.y + r.h / 2);
  return piece.rot % 2 ? { across: r.h, along: r.w } : { across: r.w, along: r.h };
}
