import { capTextSize, drawCapText } from '../../design/caps';
import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import type { PadPress } from '../../motion/gamepad';
import { capsFor } from '../controls';
import type { Game } from '../game';
import type { Mode } from '../modes';
import { roster } from '../roster';
import { load, save } from '../storage';
import { dayStage } from './daily';
import { JOURNEY } from './journey';
import { Progress } from './progress';
import { LocalRecords } from './records';
import { Story, type StoryPress } from './story';

/** The Story mode as `main.ts` sees it: connects the story to the page, the storage and today's date. */

/** What a key does, by where it is on the keyboard. */
const KEYS: Record<string, StoryPress> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'ok', Enter: 'ok', KeyT: 'ghost',
};
/** The only ones that go on for as long as they are held. */
const HELD: readonly StoryPress[] = ['left', 'right'];

export interface StoryModeOptions {
  game: Game;
  announce(text: string): void;
  /** The menu is open in front of it. */
  away(): boolean;
}

export class StoryMode implements Mode {
  readonly pending = null;
  readonly story: Story;
  private stop: (() => void) | null = null;

  constructor(private o: StoryModeOptions) {
    const { game } = o, progress = new Progress(load().story, story => save({ story }));
    this.story = new Story({
      game, progress, worlds: JOURNEY, records: new LocalRecords(stage => progress.run(stage)), characters: roster.all,
      announce: o.announce, away: o.away, helped: () => game.practising,
      today: () => new Date(), build: dayStage,
      hints: {
        board: (g, x, y) => drawHints(g, [cap('jump', 'play')], x, y, 'right'),
        won: (g, x, y) => drawHints(g, [cap('restart', 'again'), cap('jump', 'next'), cap('shuffle', 'levels')], x, y, 'center'),
      },
    });
  }

  enter(): void {
    const { canvas } = this.o.game, { story } = this;
    if (this.stop) return;
    story.enter();
    const at = (e: MouseEvent) => this.o.game.toLevel(e.clientX, e.clientY), playing = () => this.o.game.mode === 'play';
    const click = (e: MouseEvent) => { if (playing() && e.button === 0) { const { x, y } = at(e); story.click(x, y); } };
    const move = (e: MouseEvent) => { const { x, y } = at(e); canvas.style.cursor = playing() && story.over(x, y) ? 'pointer' : ''; };
    canvas.addEventListener('click', click);
    canvas.addEventListener('pointermove', move);
    this.stop = () => { canvas.removeEventListener('click', click); canvas.removeEventListener('pointermove', move); canvas.style.cursor = ''; };
  }
  leave(): void {
    this.stop?.();
    this.stop = null;
    this.story.leave();
  }
  restart(): void { this.story.restart(); }
  /** Another level: here one picks it on the board. */
  async skip(): Promise<void> { this.story.leaveLevel(); }

  get still(): boolean { return !this.story.race; }
  key({ code, repeat }: KeyboardEvent): boolean {
    const what = KEYS[code];
    return !!what && (!repeat || HELD.includes(what)) && this.story.press(what);
  }
  press(what: PadPress): boolean { return this.story.press(what); }
}

const cap = (control: 'jump' | 'restart' | 'shuffle', does: string): string => `[${capsFor(control)[0]}] ${does}`;

/** What some keys do, side by side: the caps of whatever is in hand. (x, y) is the middle or the right end of the words, at their top. */
function drawHints(g: CanvasRenderingContext2D, hints: string[], x: number, y: number, align: 'center' | 'right'): void {
  const sizes = hints.filter(Boolean).map(text => ({ text, ...capTextSize(text) })), gap = 12;
  const wide = sizes.reduce((sum, s) => sum + s.w, gap * (sizes.length - 1));
  let at = Math.round(align === 'center' ? x - wide / 2 : x - wide);
  for (const { text, w, h } of sizes) {
    drawCapText(g, text, at, y - Math.floor((h - 5) / 2), (word, wx, wy) => drawText(g, word, wx, wy, COLOR.dim));
    at += w + gap;
  }
}
