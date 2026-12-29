import { PLAYER_H, PLAYER_W, TILE } from '../../core/constants';
import { overlaps, playerRect } from '../../core/geometry';
import type { PlayerState, View } from '../../core/types';
import { ticks, type Encounter, type Setting } from './encounter';
import { drawAsleep, drawSnores, label } from './looks';

/** How long it takes to get them onto one's back. */
const LIFT = ticks(0.18);

/**
 * Somebody sleeps in the level. Touch them and you carry them on your back; at
 * the flag they wake up and stay. Falling is not the end: they sleep on where
 * they were, for as long as the level is not won. Being carried weighs nothing,
 * so the movement stays exactly as it is.
 */
export class Carry implements Encounter {
  readonly way = 'carry';
  readonly who;
  near = false;
  readonly gone = false;
  private tick = 0;
  private since = 0;
  private player: Readonly<PlayerState> | null = null;

  constructor(private readonly setting: Pick<Setting, 'who' | 'level' | 'place' | 'explain'>) { this.who = setting.who; }

  restart(): void { this.near = false; this.tick = 0; this.player = null; }

  step(player: Readonly<PlayerState>, tick: number): void {
    this.tick = tick;
    this.player = player;
    const { x, y } = this.setting.place;
    if (this.near || player.dead || !overlaps(playerRect(player), { x, y, w: PLAYER_W, h: PLAYER_H })) return;
    this.near = true;
    this.since = tick;
  }

  died(): boolean { return true; }

  front(g: CanvasRenderingContext2D, view: View): void {
    const { who, near, player, setting: { place, level, explain } } = this;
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
