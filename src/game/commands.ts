import { PLAYER_H, PLAYER_W, WIDTH } from '../core/constants';
import type { Level, Vec, View } from '../core/types';
import { capTextSize, CROSS_SIZE, drawCapText, drawCross, type Arm } from '../design/caps';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { lessonOf } from '../maps/lessons';
import { capsFor, CONTROLS } from './controls';

type G = CanvasRenderingContext2D;

/** What the four commands depend on. */
export interface Situation {
  level: Level;
  /** Help is there for whoever wants it. */
  offers: boolean;
  /** The practice flag is down. */
  flag: boolean;
  /** The gamepad in hand, null = the keyboard. */
  pad: string | null;
  player: Readonly<Vec>;
}

/** Seconds they stay after something has changed, and how long coming and going takes. */
const SHOWN = 4, SLIDE = 0.15;
/** Below the round. */
const TOP = 17;

/**
 * What the d-pad does, in the corner: building, help, shuffling and the flag.
 * It shows up whenever something about that has changed, such as another level,
 * and is gone again soon. As long as there is help, its line stays.
 */
export class Commands {
  private last: Situation | null = null;
  private since = -SHOWN;
  /** What the change was about. */
  private gold: Arm[] = [];
  private right = false;

  /** Once per picture. null = nobody plays, or nobody needs it. */
  look(now: Situation | null, time: number): void {
    const { last } = this;
    this.last = now;
    // the lessons have their own signs. Only help has none there, so its line comes all the same
    if (!now || lessonOf(now.level.mapId)) { this.since = -SHOWN; return; }
    const offered = now.offers && !last?.offers, flag = !!last && now.flag !== last.flag;
    if (last && now.level === last.level && now.pad === last.pad && now.offers === last.offers && !flag) return;
    // on its way already: it does not come in once more
    this.since = time - (time - this.since < SHOWN ? Math.min(SLIDE, time - this.since) : 0);
    this.gold = [...(offered ? ['west'] as const : []), ...(flag ? ['down'] as const : [])];
    const { w, h } = this.size(now), { x, y } = now.player;
    this.right = x < w + 24 && x + PLAYER_W > 0 && y < TOP + h + 16 && y + PLAYER_H > 0;
  }
  shows(time: number): boolean { return !!this.last && time >= this.since && time - this.since < SHOWN; }

  draw(g: G, { time, calm }: View): void {
    const { last, since } = this;
    if (!last) return;
    if (!this.shows(time)) { if (last.offers) this.offer(g); return; }
    const { w, h } = this.size(last), far = calm ? 1 : Math.min(1, (time - since) / SLIDE, (since + SHOWN - time) / SLIDE), out = Math.round((1 - far) * (w + 4));
    const x = this.right ? WIDTH - w - 3 + out : 3 - out;
    g.fillStyle = COLOR.night;
    g.fillRect(x, TOP, w, h);
    if (last.pad === null) this.keys(g, x, last.offers); else this.cross(g, x, last.offers);
  }

  private size({ pad, offers }: Situation): { w: number; h: number } {
    if (pad !== null) return { w: WORDS.left + CROSS_SIZE.w + WORDS.right + 8, h: CROSS_SIZE.h + 22 };
    const { w, h } = capTextSize(line(offers));
    return { w: w + 6, h: h + 4 };
  }
  /** Four words around a cross. */
  private cross(g: G, x: number, offers: boolean): void {
    const { gold } = this, left = x + 4 + WORDS.left, mid = left + (CROSS_SIZE.w - 1) / 2, y = TOP + 11, row = y + 9;
    const word = (text: string, tx: number, ty: number, arm: Arm, align: 'left' | 'center' | 'right', quiet = false) =>
      drawText(g, text, align === 'right' ? tx - textWidth(text) : tx, ty, quiet ? COLOR.line : gold.includes(arm) ? COLOR.gold : COLOR.ink, 1, align === 'center' ? 'center' : 'left');
    drawCross(g, left, y, gold);
    word('Build', mid, TOP + 3, 'up', 'center');
    word('Flag', mid, y + CROSS_SIZE.h + 3, 'down', 'center');
    word('Help', left - 4, offers ? row - 4 : row, 'west', 'right', !offers);
    word('Shuffle', left + CROSS_SIZE.w + 4, row - 4, 'east', 'left');
    if (offers) drawText(g, NO, left - 4 - textWidth(NO), row + 4, COLOR.dim);
    drawText(g, SKIP, left + CROSS_SIZE.w + 4, row + 4, COLOR.dim);
  }
  /** The same for the keyboard, in one line. */
  private keys(g: G, x: number, offers: boolean): void {
    drawCapText(g, line(offers), x + 3, TOP + 2, (text, tx, ty) => drawText(g, text, tx, ty, this.gold.includes('west') && text === 'Help' || this.gold.includes('down') && text === 'Flag' ? COLOR.gold : COLOR.ink));
  }
  private offer(g: G): void {
    const text = `[${capsFor('help')[0]}] Help, ${NO}`, { w, h } = capTextSize(text);
    g.fillStyle = COLOR.night;
    g.fillRect(3, TOP, w + 6, h + 4);
    drawCapText(g, text, 6, TOP + 2, (t, x, y) => drawText(g, t, x, y, COLOR.ink));
  }
}

const NO = CONTROLS.help.more, SKIP = CONTROLS.shuffle.more;
/** Room for the words beside the cross. */
const WORDS = { left: textWidth(NO) + 4, right: textWidth(SKIP) + 4 };
const line = (offers: boolean): string => {
  const cap = (name: 'build' | 'help' | 'shuffle' | 'practice') => `[${capsFor(name)[0]}]`;
  return `${cap('build')} Build ${offers ? `${cap('help')} Help ` : ''}${cap('shuffle')} Shuffle ${cap('practice')} Flag`;
};
