import { HEIGHT, STEP, WIDTH } from '../core/constants';
import { randomSeed } from '../core/rng';
import type { Level, Piece, PlayerState, Vec, World } from '../core/types';
import type { GameApi } from '../game/api';
import { evolve, solve } from '../generator';
import { MAPS, mapById, worldOf } from '../maps';
import { describeChange, problems, replay, standable, type Problem } from './check';
import * as edit from './edit';
import { pieceById, type Selection } from './edit';
import { History } from './history';

export type Tab = 'level' | 'add' | 'piece' | 'test' | 'saves';

/** What the solver found. Belongs to one level and goes away when that changes. */
export interface Solution { solved: boolean; text: string; path: Vec[]; run: PlayerState[] }

/** Pieces that were not edited keep moving instead of jumping back to the beginning. */
function carryOn(from: World, to: World): void {
  const states = new Map(from.pieces.map(rt => [rt.piece, rt.state])), same = to.pieces.filter(rt => states.has(rt.piece));
  if (!same.length) return;
  for (const rt of same) rt.state = { ...states.get(rt.piece)! };
  to.time = from.time;
  to.tick = from.tick;
}

const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** The state of debug mode and everything it can do. Knows nothing about HTML. */
export class Editor {
  readonly history: History;
  tab: Tab = 'level';
  /** The kind of piece the next click in the level adds. */
  adding: string | null = null;
  /** Mouse position in the level, null when it is elsewhere. */
  mouse: Vec | null = null;
  hover: Selection = null;
  showColliders = false;
  showRoute = true;
  /** Keep the small inspector open while playing. */
  watchPlay = false;
  /** Paused from in here. The menu and a level that is still loading pause the game too. */
  held = false;
  collapsed = false;
  /** The panel was last used with the mouse, so the keys belong to the level. */
  byMouse = false;
  solution: Solution | null = null;
  problems: Problem[] = [];
  message = { text: '', bad: false };
  /** Something slow is running. */
  working = false;
  private picked: Selection = null;
  private own = false;
  private listeners = new Set<() => void>();

  constructor(readonly game: GameApi) {
    this.history = new History(game.level);
    this.findProblems();
    // the pieces have to do what they did in the solver's run, also when it froze them
    game.shown = tick => this.solution?.run[tick];
    // levels that come from somewhere else, such as the N key or the next round, can be undone too
    game.on('level', level => {
      if (this.own || level === this.history.now) return;
      this.history.push(level);
      this.picked = null;
      this.changed(true);
    });
    game.on('mode', mode => {
      this.settle();
      this.adding = this.mouse = this.hover = null;
      if (mode === 'play') this.held = game.paused = false;
      // help or building may have changed the level in the middle of the run, which sends no `level`
      const other = game.level !== this.history.now;
      if (other) { this.history.push(game.level); this.picked = null; }
      this.changed(other);
    });
  }

  get level(): Level { return this.game.level; }
  get selection(): Selection { return this.picked; }
  get piece(): Piece | undefined { return pieceById(this.level, this.picked); }

  /** Called after every change, so the panel can follow. */
  onChange(listener: () => void): void { this.listeners.add(listener); }
  changed(newLevel = false): void {
    if (newLevel) {
      this.solution = null;
      this.hover = null; // may not be under the mouse any more
      if (typeof this.picked === 'number' && !this.piece) this.picked = null;
      this.findProblems();
    }
    this.listeners.forEach(l => l());
  }
  say(text: string, bad = false): void {
    this.message = { text, bad };
    this.changed();
  }

  private findProblems(): void {
    try { this.problems = problems(this.level); } catch { this.problems = []; }
  }

  // ── Editing ─────────────────────────────────────────────────────────────

  /** The one way a level gets into the game. A level that can't start is refused. */
  private load(level: Level): boolean {
    const { game } = this, before = game.level, world = game.world;
    this.own = true;
    try {
      game.setLevel(level);
      if (game.mode === 'edit') carryOn(world, game.world);
      return true;
    } catch (e) {
      game.setLevel(before);
      this.say(`That did not start, so I went back: ${reason(e)}`, true);
      return false;
    } finally { this.own = false; }
  }

  /** Changes with the same gesture (a drag, a slider) are one undo step until `settle`. */
  edit(level: Level, gesture = ''): boolean {
    if (level === this.level || !this.load(level)) return false;
    this.history.push(level, gesture);
    this.message = { text: '', bad: false };
    this.changed(true);
    return true;
  }
  settle(): void { this.history.settle(); }
  undo(): void { this.travel(this.history.undo(), 'Nothing to undo.'); }
  redo(): void { this.travel(this.history.redo(), 'Nothing to redo.'); }
  private travel(level: Level | null, nothing: string): void {
    if (!level) { this.say(nothing); return; }
    this.message = { text: '', bad: false };
    if (this.load(level)) this.changed(true);
  }

  select(what: Selection): void {
    if (this.picked === what) return;
    this.picked = what;
    this.changed();
  }
  open(tab: Tab): void {
    if (tab !== this.tab && !this.working) this.message = { text: '', bad: false };
    this.tab = tab;
    this.changed();
  }
  startAdding(type: string | null): void { this.adding = type; this.changed(); }

  add(type: string, at: Vec, gesture = ''): void {
    const { level, id } = edit.placed(this.level, type, at);
    if (this.edit(level, gesture)) this.select(id);
  }
  /** Without a mouse: near the middle, where nothing is in the way. */
  addSomewhere(type: string): void {
    const { level, id } = edit.placed(this.level, type, { x: WIDTH / 2, y: HEIGHT / 2 }), piece = pieceById(level, id)!;
    const spot = edit.freeSpot(this.level, piece, piece);
    if (this.edit(edit.moved(level, id, spot.col, spot.row))) this.select(id);
  }

  nudge(dx: number, dy: number): void {
    const { piece, picked, level } = this;
    if (piece) this.edit(edit.moved(level, piece.id, piece.col + dx, piece.row + dy), 'nudge');
    else if (picked === 'start' || picked === 'goal') {
      const spot = edit.nextSpot(standable(level, picked), level[picked], dx, dy);
      if (spot) this.edit(edit.withMarker(level, picked, spot), 'nudge');
    }
  }
  rotate(turn: 1 | -1): void { if (this.piece) this.edit(edit.rotated(this.level, this.piece.id, turn)); }
  duplicate(): void {
    const copy = this.piece && edit.duplicated(this.level, this.piece.id);
    if (copy && this.edit(copy.level)) this.select(copy.id);
  }
  remove(): void { if (this.piece) this.edit(edit.removed(this.level, this.piece.id)); }
  swap(type: string): void { if (this.piece) this.edit(edit.swapped(this.level, this.piece.id, type)); }
  clear(): void {
    if (this.edit(edit.cleared(this.level))) this.say('All pieces are gone. Undo brings them back.');
  }

  // ── Whole scenarios ─────────────────────────────────────────────────────

  /** Building and solving can take a second: say so first, then do it. */
  private work(text: string, job: () => void): void {
    if (this.working) return;
    this.working = true;
    this.say(text);
    setTimeout(() => {
      try { job(); } catch (e) { this.message = { text: `That did not work: ${reason(e)}`, bad: true }; }
      this.working = false;
      this.changed();
    }, 30);
  }
  build(o: { mapId?: string; seed?: number; difficulty?: number }, text = 'Built a new level. Undo brings back the one before.'): void {
    const { seed, difficulty } = this.level, mapId = worldOf(this.level.mapId);
    this.work('Building a level…', () => {
      try { this.game.newLevel({ mapId, seed, difficulty, ...o }); } catch (e) {
        this.load(this.history.now);
        throw e;
      }
      this.say(text);
    });
  }
  shuffle(): void { this.build({ seed: randomSeed() }, 'Shuffled. Undo brings back the level before.'); }
  otherMap(): void {
    const others = MAPS.filter(m => m.id !== worldOf(this.level.mapId)), map = others[Math.floor(Math.random() * others.length)];
    if (map) this.build({ mapId: map.id, seed: randomSeed() }, `New map: ${map.name}.`);
    else this.say('There is only one map so far.');
  }
  evolve(direction: 'harder' | 'easier'): void {
    this.work(direction === 'harder' ? 'Making it harder…' : 'Making it easier…', () => {
      const before = this.level, after = evolve(before, direction, randomSeed()), what = describeChange(before, after);
      if (!what) { this.say(`I found no way to make this level ${direction}.`); return; }
      if (this.edit(after)) this.say(`${direction === 'harder' ? 'Harder' : 'Easier'}: ${what}.`);
    });
  }

  // ── Testing ─────────────────────────────────────────────────────────────

  check(): void {
    this.work('Trying to beat it…', () => {
      const { level } = this, { solved, inputs, path, explored, needsPower } = solve(level), run = solved ? replay(level, inputs) : [];
      const tried = explored ? `${explored.toLocaleString('en')} positions tried.` : 'This is the way the engine has in mind.';
      const works = run.at(-1)?.finished;
      this.solution = {
        solved: !!works, path, run,
        text: works ? `It can be beaten in ${((run.length - 1) * STEP).toFixed(1)} s${needsPower ? ', but only with a power-up' : ''}. ${tried}`
          : solved ? `The solver found a way, but it does not reach the goal when played again. ${tried}`
          : `No way found. ${tried} There may still be one.`,
      };
      this.message = { text: '', bad: false };
      this.watchRun();
    });
  }
  /** From the beginning, so the run and the moving pieces are in step. */
  watchRun(): void { this.showRoute = true; this.game.restart(); this.changed(); }
  /** The player of the solver's run at this moment, if one is showing. */
  get runner(): PlayerState | null {
    const run = this.solution?.run;
    return run?.length && this.showRoute && this.game.mode === 'edit' ? run[Math.min(this.game.world.tick, run.length - 1)]! : null;
  }
  step(): void { this.held = this.game.paused = true; this.game.stepOnce(); this.changed(); }
  /** Anything that makes playing different from normal. */
  get bent(): boolean { return (this.held && this.game.paused) || this.game.speed !== 1 || this.game.god || this.showColliders; }

  get mapName(): string { return mapById(this.level.mapId).name; }
}
