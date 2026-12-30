import { PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import type { CharacterDef, PlayerState, View } from '../core/types';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';

/**
 * Whoever jumps out of the picture still has to know where they come down. A small
 * marker at the upper edge shows their head right below where they are, and a dot for
 * every tile they are away. Nobody gets out at the sides, and below is only the void.
 */

/** px, the plate behind the head. */
const PLATE_W = 20, PLATE_H = 14, PLATE_Y = 7;
/** More dots than this can't be counted at a glance. */
const DOTS = 8;

/** `x`: the middle of the marker. `tiles`: how far up they are, at least 1. null = they can be seen. */
export function markerOf(p: Readonly<PlayerState>): { x: number; tiles: number } | null {
  const away = -(p.y + PLAYER_H);
  if (away < 0 || p.dead || p.finished) return null;
  const x = Math.round(p.x + PLAYER_W / 2), edge = PLATE_W / 2 + 1;
  return { x: Math.max(edge, Math.min(WIDTH - edge, x)), tiles: Math.min(DOTS, 1 + Math.floor(away / TILE)) };
}

export function drawOffscreen(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, c: CharacterDef, view: View): void {
  const marker = markerOf(p);
  if (!marker) return;
  const { x, tiles } = marker, left = x - PLATE_W / 2;

  // an arrow that points up to them
  for (const [color, out] of [[T.outline, 1], [COLOR.ink, 0]] as const) {
    g.fillStyle = color;
    for (let i = 0; i < 4; i++) g.fillRect(x - i - 1 - out, 2 + i - out, (i + 1) * 2 + out * 2, 1 + out * 2);
  }

  g.fillStyle = T.outline;
  g.fillRect(left + 1, PLATE_Y, PLATE_W - 2, PLATE_H);
  g.fillRect(left, PLATE_Y + 1, PLATE_W, PLATE_H - 2);
  g.save();
  g.beginPath();
  g.rect(left + 1, PLATE_Y + 1, PLATE_W - 2, PLATE_H - 2);
  g.clip();
  // standing still, whatever they do up there: only the head is of interest
  c.draw(g, { ...p, x: x - PLAYER_W / 2, y: PLATE_Y + 4, vx: 0, vy: 0, grounded: true, running: false, sliding: false, wall: 0, kick: 0, leap: 0, dash: 0, landed: 1000 }, { ...view, calm: true });
  g.restore();

  const wide = tiles * 4 - 2, y = PLATE_Y + PLATE_H + 2;
  for (const [color, out] of [[T.outline, 1], [COLOR.ink, 0]] as const) {
    g.fillStyle = color;
    for (let i = 0; i < tiles; i++) g.fillRect(x - wide / 2 + i * 4 - out, y - out, 2 + out * 2, 2 + out * 2);
  }
}
