import { HEIGHT, PLAYER_H, PLAYER_W, STEP, WIDTH } from '../core/constants';
import type { InputFrame, PlayerState, SimEvent, View, World } from '../core/types';
import { COLOR } from '../design/palette';
import { drawText, textWidth } from '../design/text';
import { T } from '../design/theme';
import { cloneWorld, stepWorld } from '../sim/world';
import type { GameApi } from './api';

/**
 * A flag to practice from. It remembers the whole moment: where everybody is, and
 * where every blade and platform is. Until it is taken away, R and dying lead back to
 * that moment instead of the start, always the same one. Whoever wins from there has
 * practiced, no more: a mode asks `isPractice` before it counts anything.
 */

const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** Seconds one has to be able to just stand there. Rules out crumbling ground, and a laser about to fire. */
const SAFE = 1;
/** px around the flag in which the key takes it away instead of moving it. */
export const HERE = 12;

/** This moment, with the player standing still. null = nobody could stand here safely. */
export function momentOf(world: World): World | null {
  if (!world.player.grounded || world.player.dead || world.player.finished) return null;
  const moment = cloneWorld(world);
  // whatever key is held then has to be pressed again
  Object.assign(moment.player, { vx: 0, vy: 0, buffer: 0, coyote: 0, jumpHeld: true, running: false, dash: 0, powerOn: false } satisfies Partial<PlayerState>);
  const trial = cloneWorld(moment);
  trial.god = false;
  for (let t = 0; t < SAFE / STEP; t++) {
    const events = stepWorld(trial, IDLE);
    // a shield that helps is no safe place either
    if (trial.player.dead || !trial.player.grounded || events.some(e => e.type === 'power' && e.what === 'hit')) return null;
  }
  return moment;
}

/** The parts of the game that this needs. */
export interface Stage extends Pick<GameApi, 'world' | 'status' | 'mode' | 'paused' | 'underlay' | 'overlay' | 'on'> {
  /** Where a restart begins. null = at the start. A new level clears it. */
  from: World | null;
  /** The game has put that flag down, not the player: see stumbles.ts. */
  given?: boolean;
  /** The run that is going on began there. */
  readonly practising: boolean;
}

/**
 * Whether this end of a run is only practice, so that nobody may count it: a win that
 * began at the flag, and any fall while the flag is there, because the next try begins there.
 * Nobody has asked for a flag that the game has put down, so falls go on counting with that one:
 * help has to come all the same.
 */
export const isPractice = (game: Pick<Stage, 'from' | 'given' | 'practising'>, e: SimEvent): boolean =>
  e.type === 'finish' ? game.practising : e.type === 'die' && !!game.from && !game.given;

/** Seconds a word stays below the flag. */
const SHOWN = 1.6;

export class Practice {
  private word = { text: '', x: 0, y: 0, at: -SHOWN };
  private now = 0;

  /** `restart` is what R does. `announce` is for screen readers. */
  constructor(private game: Stage, private restart: () => void, private announce: (text: string) => void = () => {}) {
    game.underlay((g, view) => { if (game.from && game.mode === 'play') drawFlag(g, game.from.player, view); });
    game.overlay((g, view) => this.draw(g, view));
    game.on('level', () => { this.word.at = -Infinity; });
    game.on('sim', events => { if (events.some(e => e.type === 'finish') && game.practising) this.say('That was practice'); });
  }

  /** The key: puts the flag down here, moves it here, or takes it away when one stands at it. */
  press(): void {
    const { game } = this, { from, world: { player: p } } = game;
    if (game.mode !== 'play' || game.status !== 'playing' || game.paused) return;
    if (from && Math.hypot(from.player.x - p.x, from.player.y - p.y) <= HERE) {
      const again = game.practising;
      game.from = null;
      game.given = false;
      this.say(again ? 'Now for real' : 'Flag taken away');
      // nobody gets a head start on a run that counts
      if (again) this.restart();
      return;
    }
    const moment = momentOf(game.world);
    if (moment) { game.from = moment; game.given = false; }
    this.say(!moment ? 'No safe place' : from ? 'Flag moved' : 'Practice flag');
  }

  private say(text: string): void {
    const { x, y } = this.game.world.player;
    this.word = { text, x: x + PLAYER_W / 2, y, at: this.now };
    this.announce(text);
  }

  /** A word in the middle of the top edge for as long as nothing counts, and what just happened to the flag. */
  private draw(g: CanvasRenderingContext2D, view: View): void {
    const { game, word } = this;
    this.now = view.time;
    if (game.mode !== 'play') return;
    if (game.practising) {
      const w = textWidth(SIGN) + 6, x = Math.round((WIDTH - w) / 2);
      g.fillStyle = COLOR.ink;
      g.fillRect(x, 3, w, 11);
      drawText(g, SIGN, x + 3, 6, COLOR.night);
    }
    if (view.time - word.at >= SHOWN) return;
    const half = textWidth(word.text) / 2 + 3, x = Math.round(Math.max(half, Math.min(WIDTH - half, word.x)));
    // under the feet, because above the head is where power-ups explain themselves
    const y = Math.min(HEIGHT - 8, Math.round(word.y) + PLAYER_H + 7);
    // a dark rim, to be read in front of anything
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) drawText(g, word.text, x + dx, y + dy, T.outline, 1, 'center');
    drawText(g, word.text, x, y, COLOR.ink, 1, 'center');
  }
}
const SIGN = 'Practice';

/** px. Taller than whoever stands in front of it. */
export const POLE = 27;
/** Without the colour of the one at the goal, and it hangs down. */
function drawFlag(g: CanvasRenderingContext2D, p: Readonly<PlayerState>, view: View): void {
  const x = Math.round(p.x) + (PLAYER_W >> 1), y = Math.round(p.y) + PLAYER_H;
  g.fillStyle = T.outline;
  g.fillRect(x - 2, y - POLE, 3, POLE);
  g.fillRect(x, y - POLE, 10, 10);
  g.fillStyle = COLOR.ink;
  g.fillRect(x - 1, y - POLE + 1, 1, POLE - 1);
  for (let i = 0; i < 8; i++) {
    const hang = Math.floor(i / 3), wave = view.calm ? 0 : Math.round(Math.sin(view.time * 3 - i * 0.8) * 0.6);
    g.fillStyle = i % 4 < 2 ? COLOR.dim : COLOR.ink;
    g.fillRect(x + i, y - POLE + 1 + hang + wave, 1, 6);
  }
}
