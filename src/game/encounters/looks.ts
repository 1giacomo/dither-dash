import { HEIGHT, WIDTH } from '../../core/constants';
import type { Vec, View } from '../../core/types';
import { frameOf, still, type Creature } from '../../characters/creature';
import type { Frame } from '../../characters/frame';
import { COLOR } from '../../design/palette';
import { drawText, textWidth } from '../../design/text';
import { T } from '../../design/theme';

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
