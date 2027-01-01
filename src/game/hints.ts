import type { Vec, View } from '../core/types';
import { capArt, drawCap } from '../design/caps';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { capsFor, CONTROLS, type ControlName } from './controls';
import { overHead } from './hold';

/** Seconds the offer of help stays, and how long a hint takes to come up. The key works as long as the offer stands. */
export const SHOWN = 5;
const RISE = 0.12, UP = 4;

/** What there is to know about the player right now. */
export interface Situation {
  /** Help is there for whoever wants it: how often it was offered by now. 0 = there is none. */
  offer: number;
  /** They get nowhere. */
  stuck: boolean;
  /** They stand at the practice flag the game has put down, and may not want it. */
  given?: boolean;
  /** That flag is gone, and from now on it is theirs to put down. */
  flag?: boolean;
  /** Name of the very first piece, as long as nobody has built with it. */
  toTry?: string | null;
}
interface Hint { control: ControlName; /** What the key does, and smaller below that, why or what else. */ does: string; more: string }
const HELP: Hint = { control: 'help', does: CONTROLS.help.does, more: CONTROLS.help.more };
const STUCK: Hint = { control: 'restart', does: CONTROLS.restart.does, more: 'stuck?' };
const REAL: Hint = { control: 'practice', does: 'For real', more: 'from the start' };
const FLAG: Hint = { control: 'practice', does: CONTROLS.practice.does, more: 'wherever you stand' };

/**
 * One key at a time, over the player's head, and only in the moment when it is
 * of use: help when it has just been offered, starting again as long as they are
 * stuck, the practice flag once the game has shown what it is good for, and building
 * when the very first piece has come. Nothing else is ever pointed out while somebody
 * plays. All of the keys are in the menu.
 */
export class Hints {
  private offered = 0;
  /** Seconds the offer is still shown. Time in the menu is not taken off. */
  private left = 0;
  private last = 0;
  private hint: Hint | null = null;
  private build: Hint = { control: 'build', does: CONTROLS.build.does, more: '' };
  private since = 0;

  constructor(private announce: (text: string) => void = () => {}) {}

  /** Once per picture. null = nobody plays right now. */
  look(now: Situation | null, time: number): void {
    const passed = time - this.last;
    this.last = time;
    if (!now) { this.show(null, time); return; }
    if (now.offer && now.offer !== this.offered) { this.offered = now.offer; this.left = SHOWN; } else if (!now.flag) this.left -= passed;
    if (!now.offer) this.left = 0;
    if (now.toTry) this.build.more = `with your ${now.toTry}`;
    this.show(now.stuck ? STUCK : now.flag ? FLAG : this.left > 0 ? HELP : now.given ? REAL : now.toTry ? this.build : null, time);
  }
  private show(hint: Hint | null, time: number): void {
    if (hint === this.hint) return;
    this.hint = hint;
    this.since = time;
    if (hint) this.announce(`${hint.does}: ${capsFor(hint.control)[0]}`);
  }
  /** What is pointed out right now. */
  get shows(): ControlName | null { return this.hint?.control ?? null; }

  /** `taken`: px over the head where a power-up shows how much of it is left. */
  draw(g: CanvasRenderingContext2D, at: Vec, { time, calm }: View, taken = 0): void {
    const { hint } = this;
    if (!hint) return;
    const cap = capsFor(hint.control)[0]!, { w: capW, h: capH } = capArt(cap), w = capW + Math.max(textWidth(hint.does), textWidth(hint.more)) + 12, h = Math.max(capH, 13) + 6;
    const { x, y: top } = overHead(at, w, h, taken), y = top + (calm ? 0 : Math.round(UP * Math.max(0, 1 - (time - this.since) / RISE))), text = y + ((h - 13) >> 1);
    g.fillStyle = COLOR.night;
    g.fillRect(x, y, w, h);
    drawCap(g, cap, x + 4, y + ((h - capH) >> 1));
    drawText(g, hint.does, x + capW + 8, text, COLOR.ink);
    drawText(g, hint.more, x + capW + 8, text + 8, COLOR.dim);
  }
}
