import { PLAYER_H, PLAYER_W, STEP, TILE } from '../../core/constants';
import { overlaps, playerRect } from '../../core/geometry';
import type { Level, PlayerState, Vec, View } from '../../core/types';
import type { Creature } from '../../characters/creature';
import { drawAsleep, drawSnores, label } from './looks';

export const ticks = (seconds: number): number => Math.round(seconds / STEP);
/** How long it takes to get them onto one's back. */
const LIFT = ticks(0.18);

export interface Setting {
  level: Level;
  who: Creature;
  /** Where it is proven that one can get to: the top left corner of somebody standing there. */
  place: Vec;
  /** Say in a few words what this is about. */
  explain: boolean;
}

/**
 * Somebody sleeps in the level. Touch them and you carry them on your back; at
 * the flag they wake up and stay. Falling is not the end: they sleep on where
 * they were, for as long as the level is not won.
 *
 * Lives outside the simulation: it looks at the player and never changes
 * anything, so a level plays out the same way with and without it. Being carried
 * weighs nothing, and the movement stays exactly as it is.
 */
export class Carry {
  readonly who;
  /** On the player's back: whoever wins right now takes them along. */
  near = false;
  private tick = 0;
  private since = 0;
  private player: Readonly<PlayerState> | null = null;
  private place: Vec;

  constructor(private readonly setting: Setting) { this.who = setting.who; this.place = setting.place; }

  /** A try begins. */
  restart(): void { this.near = false; this.tick = 0; this.player = null; }
  /** Something stands where they slept. On the player's back they stay: this is where a fall puts them. */
  move(place: Vec): void { this.place = place; }

  /** Once per tick, after the simulation. `tick` counts from the start of the try. */
  step(player: Readonly<PlayerState>, tick: number): void {
    this.tick = tick;
    this.player = player;
    const { x, y } = this.place;
    if (this.near || player.dead || !overlaps(playerRect(player), { x, y, w: PLAYER_W, h: PLAYER_H })) return;
    this.near = true;
    this.since = tick;
  }

  draw(g: CanvasRenderingContext2D, view: View): void {
    const { who, near, player, place, setting: { level, explain } } = this;
    if (!near || !player || player.dead) {
      drawAsleep(g, who, place, level.start.col * TILE < place.x ? -1 : 1);
      drawSnores(g, place.x + PLAYER_W + 1, place.y - 5, view);
      if (explain) label(g, 'Take them home', place.x + PLAYER_W / 2, place.y - 27);
      return;
    }
    const t = Math.min(1, (this.tick - this.since) / LIFT), back = { x: player.x - player.facing * 6, y: player.y - 12 };
    const at = { x: place.x + (back.x - place.x) * t, y: place.y + (back.y - place.y) * t };
    drawAsleep(g, who, at, player.facing);
    drawSnores(g, at.x + PLAYER_W, at.y - 5, view);
    if (explain) label(g, 'Now to the flag', player.x + PLAYER_W / 2, player.y - 36);
  }
}
