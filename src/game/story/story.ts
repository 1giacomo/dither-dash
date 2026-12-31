import type { CharacterDef, SimEvent, View } from '../../core/types';
import type { PadPress } from '../../motion/gamepad';
import type { Game } from '../game';
import { Effects } from '../effects';
import { layOut, openPlaces, Walker, type Journey, type World } from './board';
import { cameraFor, dotAt, drawBoard, onLeaf, placeAt, type PlaceState } from './board-draw';
import { DAY, dayOf, type Day } from './daily';
import { drawClock, drawGhost, drawResult, drawSplit } from './draw';
import { gap, seconds } from './times';
import type { Progress } from './progress';
import { Race } from './race';
import type { Records } from './records';
import { markOf, type Stage } from './stage';

export interface StoryOptions {
  game: Game;
  worlds: readonly World[];
  progress: Progress;
  records: Records;
  /** Everybody who can be the ghost. */
  characters: readonly CharacterDef[];
  /** For screen readers. */
  announce(text: string): void;
  /** Draws what the keys do, around this point or ending there. */
  hints: Record<'board' | 'won', (g: CanvasRenderingContext2D, x: number, y: number) => void>;
  /** The menu is open in front of it. */
  away(): boolean;
  /** Practice help is on right now, so nothing counts. */
  helped(): boolean;
  /** Which day it is, and how its level comes about. */
  today(): Date;
  build(day: Day): Promise<Stage>;
}

/** A key or a button, by what it means here. */
export type StoryPress = PadPress | 'ghost';

/** ms to look at a fall before the next try. */
const AFTER_DEATH = 650;
/** Seconds until a win can be left: whoever still presses jump at the flag has not read anything yet. */
const READ = 0.6;
/** How fast the board follows you: share of the way per second. */
const FOLLOW = 7;

/** The story: a board of fixed levels, and one of them being played. */
export class Story {
  /** null = on the board. */
  race: Race | null = null;
  private journey: Journey;
  private walker: Walker;
  private states: PlaceState[] = [];
  private camera = 0;
  private onToday = false;
  /** Read when the story is entered: building its level is work that nobody wants who plays something else. */
  private today: { id: string; day: number; month: string; stage: Stage | null } = { id: '', day: 0, month: '', stage: null };
  private last = 0;
  /** `game.time` when the level was won. */
  private won = 0;
  /** Dust, sparks and the name of the level, like in the other modes. */
  private effects = new Effects();
  private again: ReturnType<typeof setTimeout> | undefined;
  private off: (() => void)[] = [];
  private calm = false;

  constructor(private o: StoryOptions) {
    this.journey = layOut(o.worlds);
    const at = this.journey.places.findIndex(p => p.stage.id === o.progress.at);
    this.walker = new Walker(this.journey.places, Math.max(0, at));
  }

  // ── Coming and going ────────────────────────────────────────────────────

  enter(): void {
    const { game } = this.o;
    this.off = [
      game.underlay((g, view) => this.drawBehind(g, view)),
      game.overlay((g, view) => this.draw(g, view)),
      game.on('sim', events => this.happened(events)),
      // debug mode works on the level behind the board, and there things have to move
      game.on('mode', mode => { if (!this.race) game.paused = mode === 'play'; }),
    ];
    this.toBoard();
  }
  leave(): void {
    clearTimeout(this.again);
    for (const stop of this.off) stop();
    this.off = [];
    this.race = null;
    this.wanted = null;
    this.effects.clear();
    this.o.game.paused = true; // whoever comes next begins when they are ready
  }

  private toBoard(): void {
    const { game, progress } = this.o;
    clearTimeout(this.again);
    this.race = null;
    game.paused = true;
    // a new day may have begun in the meantime
    this.today = this.readDay();
    this.refresh();
    this.last = 0;
    this.camera = cameraFor(this.journey, this.walker.at);
    progress.at = this.journey.places[this.walker.at]?.stage.id ?? null;
    this.say();
  }

  private readDay(): Story['today'] {
    const date = this.o.today(), day = dayOf(date);
    if (this.today.id === day.id && this.today.stage) return this.today;
    const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.getMonth()]!;
    const today: Story['today'] = { id: day.id, day: date.getDate(), month, stage: null };
    this.o.progress.forgetKeys(day.id, DAY);
    this.o.build(day).then(stage => {
      today.stage = stage;
      if (this.wanted !== day.id || this.race) return;
      // whoever went to the menu or into debug mode meanwhile chooses again: nothing may run behind their back
      if (this.o.away() || this.o.game.mode !== 'play') this.wanted = null; else this.play(stage);
    }, error => console.error(error));
    return today;
  }
  /** Somebody chose the level of the day before it was built. */
  private wanted: string | null = null;

  private refresh(): void {
    const { progress, records } = this.o, runs = this.journey.places.map(p => progress.run(p.stage)), open = openPlaces(runs.map(r => !!r));
    this.states = this.journey.places.map((p, i) => ({ run: runs[i]!, open: open[i]!, best: records.best(p.stage) }));
  }

  // ── Playing one level ───────────────────────────────────────────────────

  play(stage: Stage): void {
    const { game, progress, announce } = this.o;
    this.wanted = null;
    this.race = new Race(stage, progress.run(stage));
    game.mode = 'play';
    // first, because the debug panel shows itself for a new level in a game that is paused
    game.paused = false;
    // a copy, so that debug mode never changes the real one
    game.setLevel(structuredClone(stage.level));
    this.mark = markOf(stage.level);
    this.effects.clear();
    this.effects.wipe(game.time);
    this.effects.message(stage.name, game.time);
    announce(stage.name);
  }
  private mark = 0;

  /** From the start, at once. */
  restart(): void {
    clearTimeout(this.again);
    if (!this.race) return;
    this.race.again();
    this.o.game.restart();
  }

  /** Nothing makes it easier than it is for everybody else. */
  private get fair(): boolean {
    const { game, helped } = this.o;
    return game.mode === 'play' && !game.god && game.speed === 1 && !helped() && this.levelIsReal;
  }
  /** Looked at once for each level that is loaded, because it takes a moment. */
  private get levelIsReal(): boolean {
    const { level } = this.o.game;
    if (level !== this.checked) { this.checked = level; this.real = markOf(level) === this.mark; }
    return this.real;
  }
  private checked: unknown = null;
  private real = true;

  private happened(events: SimEvent[]): void {
    const { game, progress, records, announce } = this.o, { race } = this;
    if (!race) return;
    this.effects.sim(events, game.character, game.time);
    if (game.mode !== 'play') return;
    for (const e of events) {
      if (e.type === 'die') this.again = setTimeout(() => this.restart(), AFTER_DEATH);
      if (e.type !== 'finish') continue;
      this.checked = null; // debug mode may have changed the level where it lies
      const { tape } = game, ticks = game.world.tick, run = { ticks, who: game.character.id, ...(tape ? { keys: tape } : {}) };
      const result = race.won(run, this.fair);
      this.won = game.time;
      if (result.better) { progress.keep(race.stage, run); records.ran(race.stage, run); }
      announce([seconds(ticks), result.counts ? 'made it' : 'practice', result.better && result.before ? `new best, ${gap(ticks - result.before.ticks)}` : ''].filter(Boolean).join(', '));
    }
  }

  /** Straight into the next level. */
  private goOn(): void {
    const { places } = this.journey, at = places.findIndex(p => p.stage.id === this.race?.stage.id);
    this.refresh();
    // the one after it. At the end, or when that one is still closed: one that is still to be beaten, or else from the first one on
    const { states } = this, on = states[at + 1]?.open && at >= 0 ? at + 1 : states.findIndex((s, i) => i !== at && s.open && !s.run);
    const next = on >= 0 ? on : at ? 0 : states.findIndex((s, i) => i !== at && s.open);
    if (next < 0) { this.toBoard(); return; }
    this.onToday = false;
    this.walker.jump(next);
    this.o.progress.at = places[next]!.stage.id;
    this.play(places[next]!.stage);
  }
  /** Another level, by hand. False when they are on the screen already. */
  leaveLevel(): boolean {
    if (!this.race) return false;
    this.toBoard();
    return true;
  }

  // ── Keys, buttons, mouse ────────────────────────────────────────────────

  /** What a key or a gamepad button does. True when it did something here. Otherwise it means what it always does. */
  press(what: StoryPress): boolean {
    const { game, progress } = this.o;
    if (this.race) {
      const { result } = this.race, read = !!result && game.time - this.won > READ;
      if (what === 'ghost') progress.ghost = !progress.ghost;
      else if (what === 'ok' && read) this.goOn();
      else return false;
      return true;
    }
    if (what === 'left' || what === 'right') {
      if (this.onToday) this.onToday = false; else this.goTo(this.walker.goal + (what === 'left' ? -1 : 1));
    } else if (what === 'up') this.onToday = true;
    else if (what === 'down') this.onToday = false;
    else if (what === 'ok') this.choose();
    else return false;
    if (what !== 'ok') this.say();
    return true;
  }

  private goTo(i: number): void {
    const open = this.states.reduce((last, s, n) => (s.open ? n : last), 0);
    this.onToday = false;
    // one can look at the first closed one, but no further
    this.walker.go(Math.min(i, open + 1));
  }
  private choose(): void {
    if (this.onToday) {
      if (this.today.stage) this.play(this.today.stage); else this.wanted = this.today.id;
      return;
    }
    const i = this.walker.goal;
    if (!this.states[i]?.open) return;
    this.walker.jump(i);
    this.play(this.journey.places[i]!.stage);
  }

  /** The mouse, in level pixels. Where one already is, a click plays. */
  click(x: number, y: number): void {
    if (this.race) { if (this.race.result && this.o.game.time - this.won > READ) this.goOn(); return; }
    if (onLeaf(x, y)) { if (this.onToday) this.choose(); else this.press('up'); return; }
    const place = this.placeAt(x, y), i = place < 0 ? this.dotAt(x, y) : place;
    if (i < 0) return;
    if (place >= 0 && i === this.walker.goal && !this.onToday) { this.choose(); return; }
    this.goTo(i);
    this.say();
  }
  /** Is there something to click? */
  over(x: number, y: number): boolean {
    return this.race ? !!this.race.result : onLeaf(x, y) || this.placeAt(x, y) >= 0 || this.dotAt(x, y) >= 0;
  }
  private placeAt(x: number, y: number): number { return placeAt(this.journey, this.camera, x, y, this.o.game.bottom); }
  private dotAt(x: number, y: number): number { return dotAt(this.journey, x, y, this.o.game.bottom); }

  private say(): void {
    if (this.onToday) { this.o.announce('The level of the day'); return; }
    const i = this.walker.goal, place = this.journey.places[i], state = this.states[i];
    if (place && state) this.o.announce(`${this.journey.lands[place.world]!.world.name} ${place.nr}, ${place.stage.name}${state.open ? '' : ', still closed'}${state.run ? `, ${seconds(state.run.ticks)}` : ''}`);
  }

  // ── Drawing ─────────────────────────────────────────────────────────────

  private drawBehind(g: CanvasRenderingContext2D, view: View): void {
    const { game, progress, characters } = this.o, { race } = this;
    if (!race || game.mode !== 'play') return;
    race.watch(game.world, this.fair);
    if (!progress.ghost || !race.ghost) return;
    const p = race.ghost.at(game.world.tick);
    if (p) drawGhost(g, characters.find(c => c.id === race.mine?.who) ?? game.character, p, view);
  }

  private draw(g: CanvasRenderingContext2D, view: View): void {
    const { game, progress, records, hints } = this.o, { race } = this;
    this.calm = view.calm;
    if (!race) { if (game.mode === 'play') this.drawTheBoard(g, view); return; }
    this.effects.draw(g, view);
    if (game.mode !== 'play') return;
    const { tick, player } = game.world;
    drawClock(g, race, records.best(race.stage), tick, this.fair);
    if (progress.ghost && !race.result) drawSplit(g, race, tick, player, view);
    if (race.result) drawResult(g, race, records.best(race.stage), game.time - this.won, view, (x, y) => hints.won(g, x, y));
  }

  private drawTheBoard(g: CanvasRenderingContext2D, { bottom }: View): void {
    if (!this.journey.places.length) return;
    // the game stands still in the meantime, so the board has a clock of its own
    const now = performance.now() / 1000, passed = this.last ? Math.min(0.1, now - this.last) : 0;
    this.last = now;
    if (this.calm) this.walker.jump(this.walker.goal); else this.walker.step(passed);
    const aim = cameraFor(this.journey, this.walker.at);
    this.camera = this.calm ? aim : this.camera + (aim - this.camera) * Math.min(1, passed * FOLLOW);
    const { stage, day, month } = this.today, { progress, records, game, hints } = this.o;
    drawBoard(g, {
      journey: this.journey, walker: this.walker, states: this.states, camera: this.camera, character: game.character, onToday: this.onToday,
      today: { day, month, stage, building: this.wanted === this.today.id, run: stage && progress.run(stage), best: stage ? records.best(stage) : { who: '', ticks: 0 } },
      keys: (x, y) => hints.board(g, x, y),
    }, { time: now, calm: this.calm, bottom });
  }
}
