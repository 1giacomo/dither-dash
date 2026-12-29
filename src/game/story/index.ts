import { COLOR } from '../../design/palette';
import { drawText } from '../../design/text';
import { labels, type PadPress } from '../../motion/gamepad';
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
  Space: 'ok', Enter: 'ok', Escape: 'start', KeyT: 'ghost',
};
/** The only ones that go on for as long as they are held. */
const HELD: readonly StoryPress[] = ['left', 'right'];

export interface StoryModeOptions {
  game: Game;
  announce(text: string): void;
  /** The gamepad in use, null = the keyboard. */
  pad(): string | null;
}

export class StoryMode implements Mode {
  readonly pending = null;
  readonly story: Story;
  private stop: (() => void) | null = null;

  constructor(private o: StoryModeOptions) {
    const { game } = o, progress = new Progress(load().story, story => save({ story }));
    this.story = new Story({
      game, progress, worlds: JOURNEY, records: new LocalRecords(stage => progress.run(stage)), characters: roster.all,
      announce: o.announce,
      // the practice flag says so on the game itself, once it is there
      helped: () => (game as { practising?: boolean }).practising === true,
      today: () => new Date(), build: dayStage,
      hints: {
        board: (g, x, y) => drawText(g, this.hint([['ok', 'play']]), x, y, COLOR.dim, 1, 'right'),
        won: (g, x, y) => drawText(g, this.hint([['select', 'again'], ['ghost', progress.ghost ? 'ghost off' : 'ghost on'], ['ok', 'next']]), x, y, COLOR.dim, 1, 'center'),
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

  get still(): boolean { return !this.story.race; }
  key({ code, repeat }: KeyboardEvent): boolean {
    const what = KEYS[code];
    return !!what && (!repeat || HELD.includes(what)) && this.story.press(what);
  }
  press(what: PadPress): boolean { return this.story.press(what); }

  /** "R again   Space next", or the same with the buttons of the gamepad in use. */
  private hint(what: [StoryPress, string][]): string {
    const pad = this.o.pad(), names = pad === null ? null : labels(pad);
    return what.flatMap(([press, does]) => {
      const key = !names ? { ok: 'Space', select: 'R', ghost: 'T' }[press as string]
        : press === 'select' ? names.select : press === 'ok' ? (names.ok === 'bottom' ? names.jump : 'A') : undefined;
      return key ? [`${key} ${does}`] : [];
    }).join('   ');
  }
}
