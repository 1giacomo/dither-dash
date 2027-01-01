import { PLAYER_H, PLAYER_W } from '../core/constants';
import { overlaps } from '../core/geometry';
import type { Rect, Vec, View } from '../core/types';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { T } from '../design/theme';

/** Where the word and the number are, and how big the number is. */
const X = 9, WORD = 7, NUMBER = 16, SIZE = 4;
/** Seconds the number takes to roll over, and how far up it goes. */
const ROLL = 0.35, UP = 5 * SIZE + 6;
const ROUND = [-1, 0, 1].flatMap(x => [-1, 0, 1].map(y => [x, y] as const)).filter(([x, y]) => x || y);

export interface Shown {
  round: number;
  /** This run is the furthest one ever. */
  record: boolean;
  /** Somebody has changed it in debug mode, so it is none of the run. */
  edited: boolean;
}

/** Text that can be read in front of anything. */
function rimmed(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size: number, rim: number): void {
  for (const [dx, dy] of ROUND) drawText(g, text, x + dx * rim, y + dy * rim, T.outline, size);
  drawText(g, text, x, y, color, size);
}

/** Which level this is: a big number in the top left corner, and nothing else. It rolls over with a win, and is golden while this run is the furthest one ever. */
export class LevelSign {
  private now = 0;
  private was = 0;
  private since = -ROLL;

  /** How much room it takes right now. */
  static area(round: number): Rect { return { x: X - 2, y: WORD - 1, w: Math.max(textWidth('Level'), textWidth(`${round}`, SIZE)) + 4, h: NUMBER + 5 * SIZE + 3 - WORD }; }

  draw(g: CanvasRenderingContext2D, { round, record, edited }: Shown, player: Vec, { time, calm }: View): void {
    if (round !== this.now) { this.was = this.now || round; this.now = round; this.since = time; }
    // nobody should have to jump behind it
    if (overlaps(LevelSign.area(round), { x: player.x, y: player.y, w: PLAYER_W, h: PLAYER_H })) return;
    if (edited) { rimmed(g, 'Your level', X, WORD, COLOR.ink, 1, 1); return; }
    const color = record && round > 2 ? COLOR.gold : COLOR.ink, t = calm || this.was === round ? 1 : Math.min(1, (time - this.since) / ROLL);
    rimmed(g, 'Level', X, WORD, COLOR.dim, 1, 1);
    if (t >= 1) { rimmed(g, `${round}`, X, NUMBER, color, SIZE, 2); return; }
    const up = Math.round((1 - (1 - t) ** 3) * UP);
    g.save();
    g.beginPath();
    g.rect(X - 2, NUMBER - 2, Math.max(textWidth(`${this.was}`, SIZE), textWidth(`${round}`, SIZE)) + 4, 5 * SIZE + 4);
    g.clip();
    rimmed(g, `${this.was}`, X, NUMBER - up, color, SIZE, 2);
    rimmed(g, `${round}`, X, NUMBER - up + UP, color, SIZE, 2);
    g.restore();
  }
}
