import { PLAYER_H, PLAYER_W, WIDTH } from '../core/constants';
import type { Vec, View } from '../core/types';
import { capArt, drawCap } from '../design/caps';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';

/** Seconds until a press is a long one, and until its sign shows up: a short press should not flicker. */
export const LONG = 0.5;
const SHOWS = 0.1;

/**
 * One key for two things. Let go at once, it does the short one. Held, it does
 * the long one as soon as the time is up. Keyboards and gamepads say when it
 * goes down; whether it still is gets asked once per picture.
 */
export class Hold {
  private held: (() => boolean) | null = null;
  private since = 0;

  constructor(private does: { short(): void; long(): void }, private now: () => number = () => performance.now() / 1000) {}

  /** It went down. `held`: is it still? */
  begin(held: () => boolean): void {
    if (this.held) return;
    this.held = held;
    this.since = this.now();
  }
  /** Something else came in front, or the window is gone: that was no press at all. */
  cancel(): void { this.held = null; }

  /** Once per picture. */
  look(): void {
    const { held } = this;
    if (!held) return;
    const still = held();
    if (still && this.now() - this.since < LONG) return;
    this.held = null;
    if (still) this.does.long(); else this.does.short();
  }
  /** How much of the long press is done, 0 … 1. null = there is nothing to show. */
  get far(): number | null {
    const passed = this.now() - this.since;
    return this.held && passed >= SHOWS ? Math.min(1, (passed - SHOWS) / (LONG - SHOWS)) : null;
  }
}

/** The bar: this many blocks, and their size with the gap to the next. */
const BLOCKS = 10, BLOCK = 4;

/** Where a small sign of this size goes: over the player's head, or below the feet when there is no room. `taken`: px over the head where something else is. */
export function overHead(at: Vec, w: number, h: number, taken = 0): Vec {
  const x = Math.round(Math.max(3, Math.min(WIDTH - w - 3, at.x + PLAYER_W / 2 - w / 2))), gap = Math.max(8, taken + 2), over = Math.round(at.y) - h - gap;
  return { x, y: over < 3 ? Math.max(3, Math.round(at.y) + PLAYER_H + gap) : over };
}

/**
 * A small sign over the player's head: the key, what comes when it is held, and
 * how much of that is done. `far` null: it is on its way, however long it takes.
 */
export function drawHold(g: CanvasRenderingContext2D, cap: string, text: string, far: number | null, at: Vec, { time, calm }: View): void {
  const { w: capW, h: capH } = capArt(cap), wide = Math.max(textWidth(text), BLOCKS * BLOCK - 1);
  const w = capW + wide + 12, h = Math.max(capH, 11) + 6;
  const { x, y } = overHead(at, w, h), left = x + capW + 8, top = y + ((h - 11) >> 1);
  g.fillStyle = COLOR.night;
  g.fillRect(x, y, w, h);
  drawCap(g, cap, x + 4, y + ((h - capH) >> 1), true);
  drawText(g, text, left, top, COLOR.ink);
  for (let i = 0; i < BLOCKS; i++) {
    // on its way: a gap runs through the full bar
    const on = far === null ? calm || (i + BLOCKS - (Math.floor(time * 14) % BLOCKS)) % BLOCKS > 2 : far * BLOCKS >= i + 1;
    g.fillStyle = on ? COLOR.gold : COLOR.line;
    g.fillRect(left + i * BLOCK, top + 8, BLOCK - 1, 3);
  }
}
