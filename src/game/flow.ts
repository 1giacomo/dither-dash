import { randomSeed } from '../core/rng';
import type { Level, SimEvent, Vec } from '../core/types';
import { evolveAhead, evolveAsync, generateAhead, generateAsync } from '../generator';
import { MAPS, mapById, worldOf } from '../maps';
import { LESSONS, lessonOf, type Move } from '../maps/lessons';
import { pieceDef } from '../pieces';
import { capsFor, inHand } from './controls';
import { drawDark } from './dark';
import { drawChoice, drawStatus, Effects } from './effects';
import type { Game } from './game';
import { kindOf, Offer, otherKind, TOLD, type Way } from './help';
import { Loot, WINS } from './loot';
import { isPractice } from './practice';
import { winPrize } from './prizes';
import { lessonLevels, readyLevels } from './ready';
import { changes, describeChange, isEdited, Rounds, type Next } from './rounds';
import type { Run } from './run';
import { stock } from './stock';
import { twistFor, type Twist } from './twist';

/** How long to look at a death, or enjoy a win or a record, before going on. */
const AFTER_DEATH = 650, AFTER_WIN = 1100, AFTER_RECORD = 2200;
/** ms into a level after which the next map is prepared, and how far off its difficulty may be when it is needed. */
const AHEAD = 1500, CLOSE_ENOUGH = 0.15;

/**
 * The rounds of Infinite: as many as you can. Turns single levels into a game
 * that gets harder when you win and easier when you are stuck. How a run begins,
 * and goes on another day, is in start.ts.
 */
export class Flow {
  /** Is it being played? */
  active = false;
  /** The title is up: nothing counts yet, but there is dust and there are sparks. */
  demo = false;
  /** Lessons still to come. */
  private lessons: Move[] = [];
  readonly rounds = new Rounds();
  readonly effects = new Effects();
  /** In the last rounds on a map there is a piece to win. */
  readonly loot = new Loot();
  /** null = a different map each time. */
  mapId: string | null = null;
  /** What is odd about this level, until it is beaten. */
  private twist: Twist | null = null;
  /** Help has come, and there is a choice. */
  private offer: Offer | null = null;
  /** How hard it was before the last death made it easier. */
  private easedFrom = 0;
  private roundStarted = 0;
  private turn = 0;
  private own = false;
  /** Resolves when the level that is being built has arrived. null = none is on its way. */
  pending: Promise<void> | null = null;
  /** The next map, built while the player is busy with this one. It takes longer than one likes to wait. */
  private ahead: { mapId: string | null; from: string; difficulty: number; level: Promise<Level> } | null = null;
  private soon: ReturnType<typeof setTimeout> | undefined;

  /** `keep` gets the run whenever there is something new to remember. */
  constructor(private game: Game, private announce: (text: string) => void = () => {}, private keep: (run: Run) => void = () => {}) {
    game.overlay((g, view) => {
      if (!this.active && !this.demo) return;
      const playing = this.active && game.mode === 'play';
      if (playing) {
        if (this.twist?.kind === 'dark') drawDark(g, game.world, view, game.status === 'won' ? 0 : game.world.time);
        if (!game.paused && !game.practising && this.loot.follow(game.world)) {
          this.say(`${WINS} rounds without falling`);
          this.remember();
        }
        this.loot.draw(g, view);
      }
      this.effects.draw(g, view);
      if (!playing) return;
      this.loot.drawCount(g, drawStatus(g, { ...this.rounds.standing, edited: isEdited(game.level) }), 6);
      if (this.offer && this.asks) drawChoice(g, this.question(this.offer));
    });
    game.on('sim', events => this.happened(events));
    // debug mode or the console loaded something: whatever we were preparing is out of date
    game.on('level', () => {
      if (this.own || (!this.active && !this.demo)) return;
      this.cancel();
      this.rounds.skipped();
      this.loot.resume(null);
      this.dress(null);
      this.effects.clear();
      this.roundStarted = game.time;
      this.remember();
    });
    game.on('mode', () => { if (!this.active) return; this.cancel(); this.loot.resume(null); this.rounds.release(); this.roundStarted = game.time; });
  }

  /** Play this run from here on. Its level is the one that is on the screen already. */
  begin(run: Omit<Run, 'level'>): void {
    this.cancel();
    this.active = true;
    this.demo = false;
    this.rounds.begin(run);
    this.lessons = [...run.lessons];
    this.loot.resume(run.piece ?? null);
    if (this.loot.kept) this.rounds.hold(WINS - this.loot.kept.won);
    else this.bring(this.game.level, 'new');
    this.dress(run.twist);
    this.roundStarted = this.game.time;
    this.remember();
    this.lookAhead();
  }
  /** Another mode has the game now: nothing arrives any more, and nothing stays on the screen. */
  stop(): void {
    this.cancel();
    clearTimeout(this.soon);
    this.active = this.demo = false;
    this.effects.clear();
    this.dress(null);
  }
  /** Something odd about the level that is on the screen, or nothing. */
  dress(twist: Twist | null = null): void {
    this.twist = twist;
    this.game.look = twist?.kind === 'broken' ? twist.look : null;
  }
  /** The run so far. */
  get run(): Run { return { ...this.rounds.standing, level: this.game.level, lessons: this.lessons, piece: this.loot.kept, twist: this.twist }; }
  /** What somebody is building in debug mode is not part of the run. */
  private remember(): void { if (this.active && !isEdited(this.game.level)) this.keep(this.run); }

  private happened(events: SimEvent[]): void {
    if (!this.active && !this.demo) return;
    this.effects.sim(events, this.game.character, this.game.time);
    if (!this.active || this.game.mode !== 'play' || this.pending) return; // another level is on its way already
    const edited = isEdited(this.game.level);
    for (const e of events) {
      // no round, no medal, no habit, and nothing gets easier either: just once more
      if (isPractice(this.game, e)) {
        if (e.type === 'die') this.dropPiece(); // or the flag would be a way out of every fall
        void this.after(e.type === 'finish' ? AFTER_WIN : AFTER_DEATH, () => null);
        continue;
      }
      if (e.type === 'die') {
        this.dropPiece();
        const { difficulty } = this.rounds, next = this.rounds.died({ x: e.x, y: e.y }, edited);
        this.easedFrom = difficulty;
        if (this.offer?.now.kind === 'none') { // no means no
          this.rounds.chose(difficulty);
          next.level = 'same';
        }
        void this.after(AFTER_DEATH, () => next.level === 'easier' ? this.change('easier', next.difficulty) : null, 'easier');
      }
      if (e.type === 'finish') {
        const { way, level } = this.game, lesson = !edited && !!lessonOf(level.mapId);
        const piece = edited || lesson ? null : this.loot.won();
        if (!piece && !this.loot.here) this.rounds.release(); // left behind: nothing to stay for
        const next = lesson ? this.rounds.learned() : this.rounds.won(this.game.time - this.roundStarted, edited, way ? { way, level } : undefined);
        const news = next.record ? [`New record: round ${this.rounds.round}`] : [];
        if (piece && stock.unlock(piece)) news.unshift(`${pieceDef(piece).name} is yours`);
        if (!edited && this.twist?.kind === 'broken') winPrize('broken');
        const alone = !edited && this.offer?.now.kind === 'none';
        if (alone) winPrize('stubborn');
        if (news.length) this.effects.celebrate(this.game.time);
        this.say(edited ? 'It can be beaten' : news.join(', ') || (alone ? 'Made it without help' : 'Made it'));
        this.remember();
        void this.after(news.length ? AFTER_RECORD : AFTER_WIN, () => {
          this.roundStarted = this.game.time;
          if (next.level === 'same') return null;
          if (lesson) return Promise.resolve(this.nextLesson());
          return next.level === 'new' ? this.fresh(next.difficulty) : this.harder(next);
        }, 'harder', next.why);
      }
    }
  }

  /** A round begins. There may be a piece to win, and then the level stays for exactly as long as that takes. */
  private bring(level: Level, how: 'new' | 'harder' | 'easier'): void {
    const { loot, rounds } = this;
    rounds.expects(level);
    if (lessonOf(level.mapId)) loot.resume(null);
    else if (how === 'easier') loot.changed(level);
    else if (loot.arrive(level, how === 'new', rounds.left)) rounds.hold(WINS);
    if (!loot.here) rounds.release();
  }
  /** It breaks, where it is. */
  private dropPiece(): void {
    if (!this.loot.lose()) return;
    this.rounds.release();
    this.effects.shatter(this.loot.spot, this.game.time);
    this.remember();
  }
  /** A piece to win waits above the start, now. For trying it out in the browser console: flow.tryPiece('gadget.fan') */
  tryPiece(type: string): boolean {
    if (!stock.missing().includes(type) || !this.loot.offer(this.game.level, type)) return false;
    this.rounds.hold(WINS);
    this.game.restart();
    return true;
  }

  /** The next lesson, or the first level of the real game. Both are there at once. */
  private nextLesson(): Level {
    const move = this.lessons.shift();
    return (move && lessonLevels()[LESSONS.findIndex(l => l.move === move)]) || readyLevels(this.mapId)[0]!;
  }

  /** Work out the next level while the player watches, then show it. null = the same one again. */
  private async after(ms: number, prepare: () => Promise<Level> | null, direction: 'harder' | 'easier' = 'harder', why?: Next['why']): Promise<void> {
    const turn = ++this.turn, making = prepare(), done = this.arrive(turn, ms, making, direction, why);
    this.pending = making && done;
    await done;
    if (turn === this.turn) this.pending = null;
  }
  private async arrive(turn: number, ms: number, making: Promise<Level> | null, direction: 'harder' | 'easier', why?: Next['why']): Promise<void> {
    const pause = new Promise(done => setTimeout(done, ms));
    const before = this.game.level, deaths = [...this.rounds.deathSpots], was = { difficulty: this.easedFrom, twist: this.twist };
    // without a next level, the same one again is better than being stuck
    const level = await making?.catch(error => { console.error(error); return null; });
    await pause;
    if (turn !== this.turn) return;
    if (!level) return this.game.restart();
    this.show(level, before, direction, why);
    if (direction === 'easier') this.choice(before, level, deaths, was);
    this.lookAhead();
  }

  /** The help is there. Get another kind ready, for whoever wants that, or none. */
  private choice(before: Level, level: Level, deaths: readonly Vec[], was: Pick<Way, 'difficulty' | 'twist'>): void {
    const kind = kindOf(before, level), { difficulty } = this.rounds, { twist } = this;
    if (!kind || lessonOf(level.mapId)) return; // lessons get by without words
    const offer = this.offer = new Offer({ kind: 'help', level, difficulty, twist }, { kind: 'none', level: before, ...was });
    evolveAhead(before, 'easier', randomSeed(), { deaths, difficulty, help: otherKind(kind) })
      .then(other => offer.add({ kind: 'other', level: other, difficulty, twist }), () => {}); // then there is one less to choose from
  }
  /** Is the choice on the screen right now? Only then does the d-pad answer it: later, down is another level. */
  get asks(): boolean {
    const { game } = this;
    return !!this.offer && !this.pending && !game.practising && !game.paused && game.mode === 'play' && game.status === 'playing' && game.world.time < TOLD;
  }
  /** One key goes through what there is. A gamepad has a button for each answer. */
  private question(offer: Offer): string {
    if (inHand.pad === null) return `[${capsFor('help')[0]}] ${offer.question}`;
    const [yes, no] = capsFor('answer'), other = offer.has('other') ? `  [${capsFor('next')[0]}] other help` : '';
    return `[${yes}] ${offer.now.kind === 'none' ? 'help after all' : 'thanks'}  [${no}] no help${other}`;
  }
  /** The d-pad while that is on the screen. False: it was not about this. */
  answer(what: 'yes' | 'no' | 'other'): boolean {
    const { offer } = this;
    if (!offer || !this.asks) return false;
    if (what === 'yes' && offer.now.kind !== 'none') this.offer = null; // it stays as it is
    else if (what === 'other' && !offer.has('other')) return true; // a moment too early, and nobody wants to lose the level for that
    else this.choose(what === 'yes' ? 'help' : what === 'no' ? 'none' : offer.now.kind === 'other' ? 'help' : 'other');
    return true;
  }
  /** Other help, or none, or this one after all. From the start, with no more to it than one key. */
  choose(kind?: Way['kind']): void {
    const { offer, game } = this;
    if (!offer || this.pending || game.mode !== 'play' || game.status === 'won') return;
    const way = kind ? offer.pick(kind) : offer.turn(), { without } = offer;
    if (!way) return;
    this.turn++; // a restart may be due after a death
    this.own = true;
    game.setLevel(way.level);
    this.own = false;
    this.rounds.chose(way.difficulty);
    this.bring(way.level, 'easier');
    this.dress(way.twist);
    this.effects.arrive(changes(without, way.level).added, game.time);
    this.say(way.kind === 'none' ? 'Without help' : describeChange(without, way.level, 'easier'));
    this.remember();
  }

  private change(direction: 'harder' | 'easier', difficulty: number, { close, went, sky }: Partial<Next> = {}): Promise<Level> {
    return evolveAsync(this.game.level, direction, randomSeed(), { deaths: this.rounds.deathSpots, difficulty, ...(went ? { went } : {}), ...(close ? { close, sky: !!sky } : {}) });
  }
  /** One step further. When the engine finds nothing more to do here, not even at a second try, this level is used up. */
  private async harder(next: Next): Promise<Level> {
    const before = this.game.level;
    const other = (l: Level) => { const { added, removed } = changes(before, l); return l.seed !== before.seed || added.length + removed.length > 0; };
    for (let i = 0; i < 2; i++) {
      const level = await this.change('harder', next.difficulty, next);
      if (other(level) || this.game.level !== before) return level;
    }
    if (this.loot.here) return before; // it stays until the piece is won, or lost
    this.rounds.skipped();
    return this.fresh(next.difficulty);
  }
  private fresh(difficulty: number): Promise<Level> {
    const { ahead } = this;
    this.ahead = null;
    const fits = ahead && ahead.mapId === this.mapId && ahead.from === this.game.level.mapId && Math.abs(ahead.difficulty - difficulty) <= CLOSE_ENOUGH;
    return fits ? ahead.level.catch(() => this.build(difficulty)) : this.build(difficulty);
  }
  private build(difficulty: number, make = generateAsync): Promise<Level> {
    const others = MAPS.filter(m => m.id !== worldOf(this.game.level.mapId));
    const map = this.mapId ? mapById(this.mapId) : others[Math.floor(Math.random() * others.length)] ?? MAPS[0]!;
    return make({ map, seed: randomSeed(), difficulty });
  }
  /** Not at once: right after a change the player may still want something else. */
  private lookAhead(): void {
    clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      // it will be needed after a win or two
      const difficulty = Math.min(1, this.rounds.difficulty + 0.1), from = this.game.level.mapId, { mapId, ahead } = this;
      if (!this.active || this.pending || this.game.mode !== 'play') return;
      if (ahead && ahead.mapId === mapId && ahead.from === from && Math.abs(ahead.difficulty - difficulty) <= CLOSE_ENOUGH) return;
      const level = this.build(difficulty, generateAhead);
      level.catch(() => {}); // whoever uses it deals with that
      this.ahead = { mapId, from, difficulty, level };
    }, AHEAD);
  }

  private show(level: Level, before: Level, direction: 'harder' | 'easier', why?: Next['why']): void {
    this.own = true;
    this.game.setLevel(level);
    this.own = false;
    this.rounds.changed();
    this.offer = null;
    const lesson = !!lessonOf(level.mapId);
    // the same scenario with something added, or another one altogether?
    const { added } = changes(before, level), same = level.mapId === before.mapId && level.seed === before.seed;
    this.bring(level, same ? direction : 'new');
    if (direction === 'harder') this.dress(lesson ? null : twistFor(level, this.rounds.round, same));
    else if (this.twist?.kind === 'dark') this.dress(null); // help: the light is back on
    const now = this.game.time;
    if (same) {
      this.effects.arrive(added, now);
      this.say(describeChange(before, level, direction, why));
    } else {
      this.effects.wipe(now);
      // lessons get by without words
      if (lesson) this.effects.hush(); else this.say(mapById(level.mapId).name);
    }
    if (direction === 'harder' && this.twist) {
      if (this.twist.kind === 'broken') this.game.tear = 1;
      this.say(this.twist.kind === 'broken' ? 'Something is wrong' : 'Lights out');
    }
    this.remember();
  }

  private say(text: string): void {
    this.effects.message(text, this.game.time);
    this.announce(text);
  }

  /** Another scenario, now. It does not count as a round. Whoever skips a lesson knows how to play. */
  async skip(): Promise<void> {
    this.dropPiece();
    this.rounds.skipped();
    this.lessons = [];
    this.roundStarted = this.game.time;
    await this.after(0, () => this.fresh(this.rounds.difficulty));
  }
  /** From the start, now. A level that is on its way still comes: after a death it may be the help the player is due. */
  restart(): void {
    if (this.pending && this.game.status !== 'playing') return;
    if (!this.pending) this.turn++;
    this.dropPiece(); // or R would be a way out of every fall
    this.game.restart();
  }
  /** Whatever is being prepared is out of date. */
  private cancel(): void {
    this.turn++;
    this.pending = null;
    this.offer = null;
  }
}
