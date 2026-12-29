import { randomSeed } from '../core/rng';
import type { Level, SimEvent } from '../core/types';
import { evolveAsync, generateAsync } from '../generator';
import { MAPS, mapById } from '../maps';
import { drawStatus, Effects } from './effects';
import type { Game } from './game';
import { changes, describeChange, isEdited, Rounds } from './rounds';

/** How long to look at a death, or enjoy a win, before going on. */
const AFTER_DEATH = 650, AFTER_WIN = 1100;

/** Turns single levels into a game: rounds that get harder when you win and easier when you are stuck. */
export class Flow {
  readonly rounds = new Rounds();
  readonly effects = new Effects();
  /** null = a different map each time. */
  mapId: string | null = null;
  private roundStarted = 0;
  private turn = 0;
  private own = false;
  /** Resolves when the level that is being built has arrived. null = none is on its way. */
  pending: Promise<void> | null = null;

  constructor(private game: Game, private announce: (text: string) => void = () => {}) {
    game.overlay((g, view) => {
      this.effects.draw(g, view);
      if (game.mode === 'play') drawStatus(g, { ...this.status(), edited: isEdited(game.level) });
    });
    game.on('sim', events => this.happened(events));
    // debug mode or the console loaded something: whatever we were preparing is out of date
    game.on('level', () => {
      if (this.own) return;
      this.cancel();
      this.rounds.skipped();
      this.effects.clear();
      this.roundStarted = game.time;
    });
    game.on('mode', () => { this.cancel(); this.roundStarted = game.time; });
  }

  private status() { return { round: this.rounds.round, difficulty: this.rounds.difficulty }; }

  private happened(events: SimEvent[]): void {
    this.effects.sim(events, this.game.character, this.game.time);
    if (this.game.mode !== 'play' || this.pending) return; // another level is on its way already
    const edited = isEdited(this.game.level);
    for (const e of events) {
      if (e.type === 'die') {
        const next = this.rounds.died({ x: e.x, y: e.y }, edited);
        void this.after(AFTER_DEATH, () => next.level === 'easier' ? this.change('easier', next.difficulty) : null, 'easier');
      }
      if (e.type === 'finish') {
        const next = this.rounds.won(this.game.time - this.roundStarted, edited);
        this.say(edited ? 'It can be beaten' : 'Made it');
        void this.after(AFTER_WIN, () => {
          this.roundStarted = this.game.time;
          if (next.level === 'same') return null;
          return next.level === 'new' ? this.fresh(next.difficulty) : this.change('harder', next.difficulty);
        });
      }
    }
  }

  /** Work out the next level while the player watches, then show it. null = the same one again. */
  private async after(ms: number, prepare: () => Promise<Level> | null, direction: 'harder' | 'easier' = 'harder'): Promise<void> {
    const turn = ++this.turn, making = prepare(), done = this.arrive(turn, ms, making, direction);
    this.pending = making && done;
    await done;
    if (turn === this.turn) this.pending = null;
  }
  private async arrive(turn: number, ms: number, making: Promise<Level> | null, direction: 'harder' | 'easier'): Promise<void> {
    const pause = new Promise(done => setTimeout(done, ms));
    const before = this.game.level;
    // without a next level, the same one again is better than being stuck
    const level = await making?.catch(error => { console.error(error); return null; });
    await pause;
    if (turn !== this.turn) return;
    if (!level) return this.game.restart();
    this.show(level, before, direction);
  }

  private change(direction: 'harder' | 'easier', difficulty: number): Promise<Level> {
    return evolveAsync(this.game.level, direction, randomSeed(), { deaths: this.rounds.deathSpots, difficulty });
  }
  private fresh(difficulty: number): Promise<Level> {
    const others = MAPS.filter(m => m.id !== this.game.level.mapId);
    const map = this.mapId ? mapById(this.mapId) : others[Math.floor(Math.random() * others.length)] ?? MAPS[0]!;
    return generateAsync({ map, seed: randomSeed(), difficulty });
  }

  private show(level: Level, before: Level, direction: 'harder' | 'easier'): void {
    this.own = true;
    this.game.setLevel(level);
    this.own = false;
    this.rounds.changed();
    const now = this.game.time;
    // the same scenario with something added, or another one altogether?
    const { added } = changes(before, level), same = level.mapId === before.mapId && added.length < Math.max(3, level.pieces.length / 2);
    if (same) {
      this.effects.arrive(added, now);
      this.say(describeChange(before, level, direction));
    } else {
      this.effects.wipe(now);
      this.say(mapById(level.mapId).name);
    }
  }

  private say(text: string): void {
    this.effects.message(text, this.game.time);
    this.announce(text);
  }

  /** Another scenario, now. */
  async skip(): Promise<void> {
    this.rounds.skipped();
    this.roundStarted = this.game.time;
    await this.after(0, () => this.fresh(this.rounds.difficulty));
  }
  /** From the start, now. A level that is on its way still comes: after a death it may be the help the player is due. */
  restart(): void {
    if (this.pending && this.game.status !== 'playing') return;
    if (!this.pending) this.turn++;
    this.game.restart();
  }
  /** Whatever is being prepared is out of date. */
  private cancel(): void {
    this.turn++;
    this.pending = null;
  }
}
