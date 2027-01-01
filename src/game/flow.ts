import { PLAYER_W } from '../core/constants';
import { randomSeed } from '../core/rng';
import type { Level, Piece, SimEvent, Vec } from '../core/types';
import { evolveAhead, evolveAsync, pack, solveAhead } from '../generator';
import { mapById, worldOf } from '../maps';
import { LESSONS, lessonOf, type Move } from '../maps/lessons';
import { landsOn } from '../sim/swap';
import { drawDark } from './dark';
import { Effects } from './effects';
import type { Game } from './game';
import { Help, type Helped } from './help';
import { LevelSign } from './level-sign';
import { isPractice } from './practice';
import { winPrize } from './prizes';
import { lessonLevels, readyLevels } from './ready';
import { changes, describeChange, isEdited, Rounds, type Next } from './rounds';
import type { Run } from './run';
import { FIRST_PIECES, stock } from './stock';
import { Ahead, type Wish } from './ahead';
import { twistFor, type Twist } from './twist';

/** How long to look at a death, or enjoy a win or a record, before going on. */
const AFTER_DEATH = 650, AFTER_WIN = 1100, AFTER_RECORD = 2200;
/** What has to be clear from the beginning, and again when there is something to build with. */
const BEATABLE = ['Every level can be beaten', 'Help and building are only there for fun'] as const, FOR_FUN = ['Only for fun', 'Every level can be beaten without it'] as const;
/** How much easier the level is meant to be with an idea of the engine. */
const IDEA = 0.04;

/**
 * The rounds of Infinite: as many as you can. Turns single levels into a game
 * that gets harder when you win, and easier when you are stuck and say so. How a
 * run begins, and goes on another day, is in start.ts.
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
  private sign = new LevelSign();
  /** The very first piece has just come, and nobody has built with it yet. */
  toTry: string | null = null;
  /** What is odd about this level, until it is beaten. */
  private twist: Twist | null = null;
  /** For whoever is stuck, if they want it. */
  private help = new Help((level, difficulty, deaths, waited) => (waited ? evolveAsync : evolveAhead)(level, 'easier', randomSeed(), { deaths, difficulty }));
  /** Shuffled levels and other maps, built while the player is busy with this one. */
  private ahead = new Ahead();
  private roundStarted = 0;
  private turn = 0;
  /** They got to the level at which this piece comes. Its picture comes from somewhere else, see collection/moment.ts. */
  onPiece: (type: string) => void = () => {};
  /** Is somebody building right now? Nobody can do that in the dark. */
  building: () => boolean = () => false;
  private own = false;
  /** Resolves when the level that is being built has arrived. null = none is on its way. */
  pending: Promise<void> | null = null;
  /** Help that somebody said yes to while they stood right where it belongs. */
  private coming: { before: Level; helped: Helped } | null = null;
  /** What the player has asked for, as long as it has not come. */
  private asked: { wish: Wish; turn: number } | null = null;

  /** `keep` gets the run whenever there is something new to remember. */
  constructor(private game: Game, private announce: (text: string) => void = () => {}, private keep: (run: Run) => void = () => {}) {
    game.overlay((g, view) => {
      if (!this.active && !this.demo) return;
      const playing = this.active && game.mode === 'play';
      if (playing && this.twist?.kind === 'dark' && !this.building()) drawDark(g, game.world, view, game.status === 'won' ? 0 : game.world.time);
      this.effects.draw(g, view);
      if (playing) this.sign.draw(g, { ...this.rounds.standing, edited: isEdited(game.level) }, game.world.player, view);
    });
    game.on('sim', events => this.happened(events));
    game.on('tick', () => this.bringHelp());
    // debug mode or the console loaded something: whatever we were preparing is out of date
    game.on('level', () => {
      if (this.own || (!this.active && !this.demo)) return;
      this.cancel();
      this.rounds.skipped();
      this.dress(null);
      this.effects.clear();
      this.roundStarted = game.time;
      this.remember();
    });
    game.on('mode', () => { if (!this.active) return; this.cancel(); this.roundStarted = game.time; });
  }

  /** Play this run from here on. Its level is the one that is on the screen already. */
  begin(run: Omit<Run, 'level'>): void {
    this.cancel();
    this.active = true;
    this.demo = false;
    this.rounds.begin(run);
    this.lessons = [...run.lessons];
    this.toTry = null;
    this.dress(run.twist);
    this.roundStarted = this.game.time;
    this.remember();
    this.lookAhead();
  }
  /** Another mode has the game now: nothing arrives any more, and nothing stays on the screen. */
  stop(): void {
    this.cancel();
    this.ahead.clear();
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
  get run(): Run { return { ...this.rounds.standing, level: this.game.level, lessons: this.lessons, twist: this.twist }; }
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
        void this.after(e.type === 'finish' ? AFTER_WIN : AFTER_DEATH, () => null);
        continue;
      }
      if (e.type === 'die') {
        const { difficulty } = this.rounds, next = this.rounds.died({ x: e.x, y: e.y }, edited);
        if (next.level === 'easier') {
          const deaths = [...this.rounds.deathSpots];
          this.rounds.chose(difficulty); // nothing gets easier before somebody says yes
          this.help.offer(this.game.level, difficulty, next.difficulty, deaths);
        }
        void this.after(AFTER_DEATH, () => null);
      }
      if (e.type === 'finish') {
        this.game.level.proof ??= this.game.tape ?? undefined; // a level the player has rebuilt: this is how it is done
        const { way, level } = this.game, lesson = !edited && !!lessonOf(level.mapId);
        const next = lesson ? this.rounds.learned() : this.rounds.won(this.game.time - this.roundStarted, edited, way ? { way, level } : undefined);
        const news = next.record ? [`New record: level ${this.rounds.round}`] : [];
        const none = stock.mine().length === FIRST_PIECES.length, pieces = stock.reach(this.rounds.best);
        this.toTry = none && pieces[0] || null;
        if (pieces.length) this.effects.gain({ x: e.x + PLAYER_W / 2, y: e.y }, this.game.time);
        pieces.forEach(this.onPiece);
        if (!edited && this.twist?.kind === 'broken') winPrize('broken');
        const alone = !edited && this.help.refused;
        if (alone) winPrize('stubborn');
        if (news.length) this.effects.celebrate(this.game.time);
        this.say(edited ? 'It can be beaten' : news.join(', ') || (alone ? 'Made it without help' : 'Made it'));
        this.remember();
        void this.after(news.length ? AFTER_RECORD : AFTER_WIN, () => {
          this.roundStarted = this.game.time;
          if (next.level === 'same') return null;
          if (lesson) return Promise.resolve(this.nextLesson());
          return next.level === 'new' ? this.fresh(next.difficulty) : this.harder(next);
        }, next.why);
      }
    }
  }

  /** The next lesson, or the first level of the real game. Both are there at once. */
  private nextLesson(): Level {
    const move = this.lessons.shift();
    return (move && lessonLevels()[LESSONS.findIndex(l => l.move === move)]) || readyLevels()[0]!;
  }

  /** Work out the next level while the player watches, then show it. null = the same one again. */
  private async after(ms: number, prepare: () => Promise<Level> | null, why?: Next['why']): Promise<void> {
    const turn = ++this.turn, making = prepare(), done = this.arrive(turn, ms, making, why);
    this.pending = making && done;
    await done;
    if (turn === this.turn) this.pending = null;
  }
  private async arrive(turn: number, ms: number, making: Promise<Level> | null, why?: Next['why']): Promise<void> {
    const pause = new Promise(done => setTimeout(done, ms)), before = this.game.level;
    // without a next level, the same one again is better than being stuck
    const level = await making?.catch(error => { console.error(error); return null; });
    await pause;
    if (turn !== this.turn) return;
    if (!level) return this.game.restart();
    this.show(level, before, why);
    this.lookAhead();
  }

  /** Help is there for whoever wants it: how often it was offered by now. 0 = there is none. */
  get offer(): number { return this.offers ? this.help.times : 0; }
  get offers(): boolean { return this.help.offered && this.help.suits(this.game.level) && this.free; }
  /** The player is on this level, and no other one is on its way. */
  private get free(): boolean {
    const { game } = this;
    return !this.pending && (!game.practising || game.given) && game.mode === 'play' && game.status !== 'won';
  }
  /** No to help: nobody mentions it until help is due again. False when nobody has asked. */
  refuseHelp(): boolean {
    if (!this.offers) return false;
    this.help.refuse();
    this.announce('No help');
    return true;
  }
  /** Yes to help: it appears right there, and the run goes on. False when there is none to have. */
  takeHelp(): boolean {
    const { game } = this, before = game.level, helped = this.free && this.help.suits(before) ? this.help.take() : null;
    if (!helped) return false;
    if (this.inTheWay(helped.level)) {
      // never begin anew for that: it comes as soon as there is room
      this.coming = { before, helped };
      this.say('Step aside for help');
    } else this.placeHelp(before, helped);
    return true;
  }
  /** Something new would appear on top of the player. */
  private inTheWay(level: Level): boolean {
    const { game } = this;
    return game.status === 'playing' && landsOn(game.world.player, changes(game.level, level).added);
  }
  private placeHelp(before: Level, helped: Helped): void {
    const { game } = this;
    this.coming = null;
    // with a flag the game has put down, the next try begins there as it would have
    if (game.status === 'playing' || game.given) game.swap(helped.level);
    else {
      this.turn++; // a restart may be due already
      this.put(helped.level);
    }
    this.rounds.chose(helped.difficulty);
    if (this.twist?.kind === 'dark') this.dress(null); // the light is back on
    this.effects.arrive(changes(before, helped.level).added, game.time);
    this.say(describeChange(before, helped.level, 'easier'));
    this.remember();
  }
  /** Help that was taken waits until the player is out of its way. */
  private bringHelp(): void {
    const { coming, game } = this;
    if (!coming) return;
    if (game.level !== coming.before || game.status === 'won') this.coming = null;
    else if (!this.inTheWay(coming.helped.level)) this.placeHelp(coming.before, coming.helped);
  }

  /** May the level be changed right now? After a fall it begins again first. Lessons stay as they are. */
  beginBuilding(): boolean {
    const { game } = this;
    if (!this.active || this.pending || game.paused || game.mode !== 'play' || game.status === 'won' || lessonOf(game.level.mapId)) return false;
    if (game.status === 'dead') this.restart();
    this.effects.settle();
    this.toTry = null;
    return true;
  }
  /** Where the player fell on this level: what help was offered for, and the falls since then. */
  get falls(): readonly Vec[] { return [...this.help.fallen, ...this.rounds.deathSpots]; }
  /** What the engine would do to help here, right now. */
  idea(level: Level, help: 'support' | 'less', deaths: readonly Vec[]): Promise<Level> {
    return evolveAsync(level, 'easier', randomSeed(), { deaths, difficulty: this.afterIdea, help });
  }
  private get afterIdea(): number { return Math.max(0, this.rounds.difficulty - IDEA); }
  /** The player has changed the level in the middle of the run, by hand or with an idea of the engine. It counts like any other. */
  built(added?: Piece[]): void {
    const { game } = this;
    if (added) {
      this.rounds.chose(this.afterIdea);
      this.effects.arrive(added, game.time);
    } else this.rounds.changed();
    this.help.clear();
    if (this.twist?.kind === 'dark') this.dress(null); // nobody can build in the dark
    this.remember();
    void this.prove(game.level);
  }
  /**
   * How the level can be beaten now, worked out while the player goes on. With that
   * the next one is there as quickly as ever, and the level is remembered between visits.
   */
  private async prove(level: Level): Promise<void> {
    if (level.proof) return;
    const found = await solveAhead(level).catch(() => null);
    if (!found?.solved || this.game.level !== level) return;
    level.proof = pack(found.inputs);
    this.remember();
  }

  /** One step further. When the engine finds nothing more to do here, not even at a second try, this level is used up. */
  private async harder({ difficulty, close, went, sky }: Next): Promise<Level> {
    const before = this.game.level;
    const other = (l: Level) => { const { added, removed } = changes(before, l); return l.seed !== before.seed || added.length + removed.length > 0; };
    for (let i = 0; i < 2; i++) {
      const level = await evolveAsync(before, 'harder', randomSeed(), { deaths: this.rounds.deathSpots, difficulty, ...(went ? { went } : {}), ...(close ? { close, sky: !!sky } : {}) });
      if (other(level) || this.game.level !== before) return level;
    }
    this.rounds.skipped();
    return this.fresh(difficulty);
  }
  /** Another map. */
  private fresh(difficulty: number): Promise<Level> { return this.ahead.take('map', worldOf(this.game.level.mapId), difficulty); }
  /** Whatever the player may want next is built meanwhile. Not in lessons: what comes after those is there already. */
  private lookAhead(): void {
    const { mapId } = this.game.level;
    if (!lessonOf(mapId)) this.ahead.fill(worldOf(mapId), this.rounds.difficulty);
  }

  /** A level of our own: nobody has to clean up after it. */
  private put(level: Level): void {
    this.own = true;
    this.game.setLevel(level);
    this.own = false;
  }
  private show(level: Level, before: Level, why?: Next['why']): void {
    this.put(level);
    this.rounds.changed();
    this.help.clear();
    const lesson = !!lessonOf(level.mapId);
    // the same scenario with something added, or another one altogether?
    const { added } = changes(before, level), same = level.mapId === before.mapId && level.seed === before.seed;
    // words for somebody who plays the first real level, or has the first piece: nothing odd then
    const words: readonly [string, string] | null = lesson ? null : lessonOf(before.mapId) ? BEATABLE : this.toTry ? FOR_FUN : null;
    this.dress(lesson || words ? null : twistFor(level, this.rounds.round, same));
    const now = this.game.time;
    if (same) {
      this.effects.arrive(added, now);
      this.say(describeChange(before, level, 'harder', why));
    } else {
      const shuffled = worldOf(level.mapId) === worldOf(before.mapId);
      // the map stays, and only what stands in it jumps to other places. Everything else builds up out of the dark
      if (level.mapId === before.mapId) { this.effects.clear(); this.game.tear = 1; } else this.effects.wipe(now);
      // lessons get by without words, and whoever shuffles sees what has happened
      if (lesson || shuffled) this.effects.hush(); else this.say(mapById(level.mapId).name);
      if (shuffled) this.announce('Shuffled');
    }
    if (words) this.say(...words);
    if (this.twist) {
      if (this.twist.kind === 'broken') this.game.tear = 1;
      this.say(this.twist.kind === 'broken' ? 'Something is wrong' : 'Lights out');
    }
    this.remember();
  }

  say(text: string, more = ''): void {
    this.effects.message(text, this.game.time, more);
    this.announce(more ? `${text}. ${more}` : text);
  }

  /** What the player has asked for and is still waiting for. */
  get waits(): Wish | null { return this.pending && this.asked?.turn === this.turn ? this.asked.wish : null; }
  /** New pieces in the same map, or another map. Neither is a round. Whoever wants that in a lesson knows how to play. */
  shuffle(wish: Wish): void {
    const { game, rounds } = this;
    if (!this.active || this.waits === wish) return;
    const lesson = !!lessonOf(game.level.mapId);
    rounds.skipped();
    this.lessons = [];
    this.roundStarted = game.time;
    void this.after(0, () => lesson ? Promise.resolve(readyLevels()[0]!) : this.ahead.take(wish, worldOf(game.level.mapId), rounds.difficulty));
    this.asked = { wish, turn: this.turn };
  }
  /** From the start, now. A level that is on its way still comes. */
  restart(): void {
    if (this.pending && this.game.status !== 'playing') return;
    if (!this.pending) this.turn++;
    this.game.restart();
  }
  /** Whatever is being prepared is out of date. */
  private cancel(): void {
    this.turn++;
    this.pending = null;
    this.help.clear();
  }
}
