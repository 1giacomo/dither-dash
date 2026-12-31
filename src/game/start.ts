import type { CharacterDef, Level } from '../core/types';
import { lessonOf } from '../maps/lessons';
import type { Flow } from './flow';
import type { Game } from './game';
import type { Mode } from './modes';
import { lessonLevels, readyLevels } from './ready';
import { firstRun, nextRun, readRun, type Run } from './run';
import type { Saved } from './storage';
import type { Title } from './title';

export interface StartOptions {
  game: Game; flow: Flow; title: Title;
  /** What is remembered of the last run, and whether anything at all is: if not, somebody is here for the first time. */
  saved: unknown; first: boolean;
  /** Who can be played. The title shows all of them. */
  cast(): readonly CharacterDef[];
  /** The character somebody has chosen before. Then the title shows only that one. */
  chosen: CharacterDef | null;
  /** Somebody took over this character. */
  onCharacter(character: CharacterDef): void;
}

/** Has nobody played here yet? Looking at the page alone is no visit, although it leaves something behind: when the next stranger comes. */
export const isFirstVisit = (saved: Saved): boolean => !saved.infinite && !saved.mode && !saved.character;

/** The title gives away nothing about the trap. */
const shownLessons = (): Level[] => lessonLevels().filter(l => !lessonOf(l.mapId)?.trap);

/** The mode Infinite: from opening the page to the first round, back to round 1, and away to another mode and back. */
export class Start implements Mode {
  /** The run to go on with. */
  private run: Run | null;
  private first: boolean;

  constructor(private o: StartOptions) {
    this.run = readRun(o.saved);
    this.first = o.first && !this.run;
  }

  /** Behind the title: your level as you left it, or somebody who shows how it is done. */
  open(): void {
    const { title, flow, chosen, cast } = this.o, { run } = this;
    flow.demo = true;
    // the level of last time does not work any more: the round and the difficulty still count
    if (run) {
      title.open({ kind: 'back', round: run.round, level: run.level ?? this.level() });
      flow.dress(run.twist);
    } else title.open({ kind: 'demo', levels: this.first ? shownLessons() : readyLevels(flow.mapId), cast: chosen ? [chosen] : cast() });
  }
  private level(): Level { return readyLevels(this.o.flow.mapId)[0]!; }

  /** The first key. The title is gone, and it is your turn right there. Only lessons begin with the first one, whichever is on. */
  play(): void {
    const { title, flow, game, onCharacter } = this.o, demo = title.kind === 'demo';
    if (!title.on) return;
    title.take();
    if (this.first && demo && title.index > 0) {
      game.setLevel(lessonLevels()[0]!);
      game.freshKeys();
    }
    if (demo) onCharacter(game.character);
    flow.begin(this.run ?? (this.first ? firstRun() : nextRun(flow.rounds.best)));
    this.run = null;
    this.first = false;
  }

  /** The same from the menu, where one looks for a while: from the start of the level, with whoever was chosen there. */
  playFromMenu(): void {
    const { title, game } = this.o, { character } = game, demo = title.kind === 'demo';
    if (!title.on) return;
    this.play();
    game.character = character;
    if (demo) game.restart();
  }

  // ── Mode ────────────────────────────────────────────────────────────────
  enter(): void {
    const { title, flow, game } = this.o;
    if (flow.active || title.on) return;
    const run = this.run ?? (this.first ? firstRun() : nextRun(flow.rounds.best));
    game.setLevel(run.level ?? (this.first ? lessonLevels()[0]! : this.level()));
    flow.begin(run);
    this.run = null;
    this.first = false;
  }
  leave(): void {
    const { title, flow } = this.o;
    if (flow.active) this.run = flow.run;
    title.close(true);
    flow.stop();
  }
  restart(): void { this.o.flow.restart(); }
  skip(): Promise<void> { return this.o.flow.skip(); }
  get pending(): Promise<void> | null { return this.o.flow.pending; }

  /** Round 1. The best round stays. */
  again(): void {
    const { title, flow, game } = this.o, best = Math.max(flow.rounds.best, this.run?.best ?? 1);
    title.close();
    this.run = null;
    this.first = false;
    game.setLevel(this.level());
    game.freshKeys();
    flow.begin(nextRun(best));
  }
}
