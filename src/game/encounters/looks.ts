import { HEIGHT, PLAYER_H, PLAYER_W, WIDTH } from '../../core/constants';
import type { Vec, View } from '../../core/types';
import { frameOf, still, type Creature } from '../../characters/creature';
import { Frame } from '../../characters/frame';
import { COLOR, rgb } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { T } from '../../design/theme';

/** What the encounters have in common on screen. */
type G = CanvasRenderingContext2D;

/** A few words next to something, readable in front of anything and never outside the picture. */
export function label(g: G, text: string, x: number, y: number, color: string = COLOR.ink): void {
  const half = textWidth(text) / 2 + 3, cx = Math.round(Math.max(half, Math.min(WIDTH - half, x))), top = Math.round(Math.max(3, Math.min(HEIGHT - 9, y)));
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) drawText(g, text, cx + dx, top + dy, T.outline, 1, 'center');
  drawText(g, text, cx, top, color, 1, 'center');
}

const sleeping = new Map<string, Frame>();
/** Somebody asleep. Always the same picture, so it is put together once. */
export function drawAsleep(g: G, c: Creature, at: Vec, facing: 1 | -1): void {
  let frame = sleeping.get(c.id);
  if (!frame) sleeping.set(c.id, frame = frameOf(c, still(c, 'idle', { blink: true, stretch: -1 })));
  frame.paint(g, Math.round(at.x), Math.round(at.y), facing, c);
}
/** Little z's that rise and thin out. */
export function drawSnores(g: G, x: number, y: number, view: View): void {
  for (let i = 0; i < 2; i++) {
    const t = view.calm ? 0.3 + i * 0.4 : (view.time * 0.5 + i / 2) % 1;
    label(g, 'z', x + t * 7 + Math.sin(t * 6) * 2, y - t * 13, t > 0.75 ? T.line : COLOR.ink);
  }
}

/** Far away things are this much smaller. */
export const FAR = 0.6;
/** Is a color (#rrggbb) one of the dark ones? */
const isDark = (color: string): boolean => {
  const [r, g, b] = rgb(color);
  return 0.3 * r + 0.59 * g + 0.11 * b < 90;
};
/**
 * A shape in the distance: smaller, one color, with a thin edge. Dark in front
 * of a bright sky; at night in the color of the wires, which can be seen there.
 * (x, y) = its feet.
 */
export function drawFar(g: G, frame: Frame, x: number, y: number, facing: 1 | -1): void {
  const cells = new Set<number>(), key = (i: number, j: number): number => (j + 40) * 100 + i + 50;
  for (let j = -19; j <= 0; j++) for (let i = -20; i <= 20; i++) {
    if (frame.get(Math.round(PLAYER_W / 2 + i / FAR), Math.round(PLAYER_H - 1 + j / FAR))) cells.add(key(i, j));
  }
  const night = isDark(T.sky[0]), body = night ? T.line : T.outline, edge = night ? T.outline : T.line;
  const dot = (i: number, j: number): void => g.fillRect(Math.round(x) + i * facing, Math.round(y) + j, 1, 1);
  for (let j = -20; j <= 0; j++) for (let i = -21; i <= 21; i++) {
    if (cells.has(key(i, j))) { g.fillStyle = body; dot(i, j); }
    else if ((i + j) % 2 === 0 && (cells.has(key(i - 1, j)) || cells.has(key(i + 1, j)) || cells.has(key(i, j + 1)))) { g.fillStyle = edge; dot(i, j); }
  }
}
