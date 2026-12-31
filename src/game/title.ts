import { HEIGHT, PLAYER_W, ROWS, WIDTH } from '../core/constants';
import type { CharacterDef, InputFrame, Level, Rect, View } from '../core/types';
import { capTextSize, drawCapText } from '../design/caps';
import { ditherRamp } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { T } from '../design/theme';
import { capsFor, inHand } from './controls';
import type { Game } from './game';
import { winning } from './ready';

/**
 * What one sees on opening the page. Two kinds:
 *   demo   the title plays itself: characters run through real levels, on the keys that prove them
 *   back   right where you left it: your level, your character asleep at the start
 *
 * The first key starts the game, right there, and counts as a movement already.
 */
export type Opening =
  | { kind: 'demo'; levels: readonly Level[]; cast: readonly CharacterDef[] }
  | { kind: 'back'; level: Level; round: number };
/** What a press on the title means. */
export type Choice = 'play' | 'new' | 'menu';

/** Seconds to enjoy a win before the next one runs, and how long the title takes to fall apart. */
const AFTER_WIN = 1.3, FALLING = 1.1, YOU = 1.6;
const NONE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

export class Title {
  /** Nobody has pressed anything yet. */
  on = false;
  private shown: Opening | null = null;
  private turn = 0;
  private wonAt = -1;
  /** When the game was taken over, and where the title was then. */
  private takenAt = -9;
  private top = 0;
  /** Without pointing at the character. */
  private quietly = false;
  /** Starting over was chosen once. Losing a run by accident would hurt, so it has to be chosen twice. */
  private asking = false;
  private spots: { choice: Choice; box: Rect }[] = [];

  constructor(private game: Game, private options: { /** Another demo begins. */ onDemo?(): void; /** Something else is in front: only the level stays. */ covered?(): boolean } = {}) {
    game.overlay((g, view) => this.draw(g, view));
  }

  get kind(): Opening['kind'] | null { return this.on && this.shown ? this.shown.kind : null; }
  /** Which of the demo's levels is running. */
  get index(): number { return this.shown?.kind === 'demo' ? this.turn % this.shown.levels.length : 0; }

  open(what: Opening): void {
    this.on = true;
    this.shown = what;
    this.turn = 0;
    this.takenAt = -9;
    this.quietly = this.asking = false;
    if (what.kind === 'demo') this.run(); else {
      this.game.setLevel(what.level);
      this.game.waiting = 'asleep';
    }
    // where nobody sleeps under it
    this.top = what.kind === 'back' && what.level.start.row < ROWS * 0.55 ? HEIGHT * 0.56 : HEIGHT * 0.17;
  }

  /** The next character beats the next level. */
  private run(): void {
    const { shown, game } = this;
    if (shown?.kind !== 'demo') return;
    this.wonAt = -1;
    const level = shown.levels[this.index]!, keys = winning(level);
    game.character = shown.cast[this.turn % shown.cast.length]!;
    game.setLevel(level);
    game.freshKeys();
    // less motion was asked for, or this one does not work: somebody stands there and waits for you
    if (game.calm || !keys) { game.waiting = 'awake'; return; }
    let tick = 0;
    game.pilot = this.left = () => keys[tick++] ?? NONE;
  }
  /** The next keys of the demo. */
  private left: () => InputFrame = () => NONE;

  /**
   * Somebody plays. From this very tick on the keys are theirs. Only whoever is
   * in mid-air goes on flying the way they flew until they land or steer, or
   * most first presses would end in a hole.
   */
  take(): void {
    const { game } = this;
    if (!this.on) return;
    this.on = false;
    this.takenAt = game.time;
    if (this.shown?.kind === 'demo' && game.status !== 'playing') {
      // between two levels: straight into the next one
      this.turn++;
      this.run();
    }
    const flying = !!game.pilot && !game.world.player.grounded;
    game.waiting = false;
    // read right now: a short press would be forgotten if the next picture takes long, as the first one may
    let press: InputFrame | null = game.readInput();
    if (!flying || press.jump) game.freshKeys();
    game.pilot = own => {
      const mine = own(), first = press ?? NONE, before = flying ? this.left() : NONE, steers = mine.left || mine.right;
      const now = { ...mine, left: mine.left || (first.left && !steers), right: mine.right || (first.right && !steers), down: mine.down || first.down, jump: mine.jump || first.jump, run: mine.run || first.run };
      press = null;
      if (!flying || game.world.player.grounded || now.left || now.right || now.down) { game.pilot = null; return now; }
      return { ...now, left: before.left, right: before.right, jump: now.jump || before.jump, run: now.run || before.run };
    };
  }

  /** It has just asked whether to start over. */
  get asks(): boolean { return this.on && this.asking; }
  /** May the run be left for a new one? The first time it asks back, unless there is nothing to lose. */
  leave(): boolean {
    const sure = this.asking || this.shown?.kind !== 'back' || this.shown.round < 2;
    this.asking = true;
    return sure;
  }

  /** Gone, for something else than playing on right there. `atOnce`: without falling apart first. */
  close(atOnce = false): void {
    if (atOnce) this.takenAt = -9;
    if (!this.on) return;
    this.on = false;
    if (!atOnce) this.takenAt = this.game.time;
    this.quietly = true;
  }

  /** What was clicked, in level pixels. Anywhere means: play. */
  at(x: number, y: number): Choice {
    return this.spots.find(({ box: b }) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)?.choice ?? 'play';
  }

  private draw(g: CanvasRenderingContext2D, view: View): void {
    const { shown, game } = this, { time, calm } = view;
    if (!shown || game.mode !== 'play') return;
    if (!this.on) {
      const since = time - this.takenAt;
      if (since < FALLING && !calm) drawLogo(g, this.top, since);
      if (shown.kind === 'demo' && !this.quietly && since < YOU && game.status === 'playing') {
        const { x, y } = game.world.player, hop = calm ? 0 : Math.round(Math.abs(Math.sin(since * 8)) * 3);
        rimmed(g, 'you!', x + PLAYER_W / 2, Math.max(4, y - 24 - hop), COLOR.gold, 2);
      }
      return;
    }
    // Somebody has made it: the next one is due. Here and not in a timer, so that it stands still with the picture
    if (shown.kind === 'demo' && !game.waiting && game.status !== 'playing') {
      if (this.wonAt < 0) this.wonAt = time;
      else if (time - this.wonAt > AFTER_WIN) { this.turn++; this.run(); this.options.onDemo?.(); }
    }
    if (this.options.covered?.()) return;
    drawLogo(g, this.top);
    let y = this.top + 5 * SCALE + 16;
    const { asking } = this, any = inHand.pad === null ? 'key' : 'button', back = shown.kind === 'back' ? shown : null;
    const again = `[${capsFor('shuffle')[0]}]`, menu = `[${capsFor('menu')[0]}]`;
    if (back) { rimmed(g, asking ? 'Start over?' : `Round ${back.round}`, WIDTH / 2, y, COLOR.ink, 2); y += 18; }
    if (!asking) {
      if (calm || time * 1.1 % 1 < 0.75) rimmed(g, `press any ${any}`, WIDTH / 2, y, COLOR.gold, 2);
      y += 18;
    }
    const more: [Choice, string][] = asking && back ? [['new', `${inHand.pad === null ? again : `[${capsFor('answer')[0]}]`} yes`], ['play', `any other ${any}: on with round ${back.round}`]]
      : [...(back ? [['new', `${again} new run`] as [Choice, string]] : []), ['menu', `${menu} menu`]];
    const sizes = more.map(([, text]) => capTextSize(text)), high = Math.max(...sizes.map(s => s.h));
    const gap = 20, wide = sizes.reduce((sum, s) => sum + s.w, gap * (more.length - 1));
    let x = Math.round((WIDTH - wide) / 2);
    this.spots = more.map(([choice, text], i) => {
      const { w, h } = sizes[i]!;
      drawCapText(g, text, x, y + ((high - h) >> 1), (word, wx, wy) => rimmed(g, word, wx + textWidth(word) / 2, wy, COLOR.ink, 1));
      const box = { x: x - gap / 2, y: y - 4, w: w + gap, h: high + 8 };
      x += w + gap;
      return { choice, box };
    });
  }
}

/** Text that can be read in front of anything. */
function rimmed(g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, scale: number): void {
  const half = textWidth(text, scale) / 2, cx = Math.max(half + 2, Math.min(WIDTH - half - 2, x));
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) drawText(g, text, cx + dx, y + dy, T.outline, scale, 'center');
  drawText(g, text, cx, y, color, scale, 'center');
}

// ── The name, out of big pixels ───────────────────────────────────────────

const NAME = 'Dither Dash';
/** As big as fits with some air around it. */
const SCALE = Math.floor((WIDTH * 0.72) / textWidth(NAME));
/** Its big pixels: where they are, in units of SCALE. */
let cells: [number, number][] | null = null;
let filled: HTMLCanvasElement | null = null;

function logo(): { cells: [number, number][]; filled: HTMLCanvasElement } {
  if (cells && filled) return { cells, filled };
  const w = textWidth(NAME), small = document.createElement('canvas');
  small.width = w; small.height = 5;
  const s = small.getContext('2d', { willReadFrequently: true })!;
  drawText(s, NAME, 0, 0, COLOR.gold);
  const { data } = s.getImageData(0, 0, w, 5);
  cells = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) cells.push([x, y]);
  filled = document.createElement('canvas');
  filled.width = w * SCALE; filled.height = 5 * SCALE;
  ditherRamp(filled.getContext('2d')!, { x: 0, y: 0, w: w * SCALE, h: 5 * SCALE }, [COLOR.ink, COLOR.gold, COLOR.gold, COLOR.orange, COLOR.red]);
  return { cells, filled };
}

/** `broken`: seconds since it fell apart into its pixels. */
function drawLogo(g: CanvasRenderingContext2D, y: number, broken = -1): void {
  const { cells, filled } = logo(), left = Math.round((WIDTH - filled.width) / 2), top = Math.round(y), S = SCALE;
  const block = (x: number, y: number, cx: number, cy: number) => g.drawImage(filled, cx * S, cy * S, S, S, x, y, S, S);
  if (broken < 0) {
    g.fillStyle = COLOR.night;
    for (const [cx, cy] of cells) g.fillRect(left + cx * S - 3, top + cy * S - 3, S + 6, S + 9);
    g.fillStyle = COLOR.crimson;
    for (const [cx, cy] of cells) g.fillRect(left + cx * S, top + cy * S + 3, S, S);
    for (const [cx, cy] of cells) block(left + cx * S, top + cy * S, cx, cy);
    return;
  }
  cells.forEach(([cx, cy], i) => {
    const t = Math.max(0, broken - noise(i, 1) * 0.12);
    const x = Math.round(left + cx * S + (noise(i, 2) - 0.5) * 300 * t), y = Math.round(top + cy * S + (noise(i, 3) - 0.9) * 170 * t + 620 * t * t);
    // it thins out while it falls, so it never hides the level for long
    if (y > HEIGHT || noise(i, 4) < broken / FALLING - 0.1) return;
    g.fillStyle = COLOR.night;
    g.fillRect(x - 1, y - 1, S + 2, S + 2);
    block(x, y, cx, cy);
  });
}
