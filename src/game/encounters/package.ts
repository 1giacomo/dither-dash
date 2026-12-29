import { PLAYER_H, PLAYER_W } from '../../core/constants';
import { overlaps, playerRect } from '../../core/geometry';
import type { PlayerState, Rect, Vec, View } from '../../core/types';
import { COLOR } from '../../design/palette';
import { T } from '../../design/theme';
import { ticks, type Encounter, type Setting } from './encounter';
import { label } from './looks';

/** When it shows up at the top, and when it has landed. */
const COMES = ticks(0.8);
export const LANDS = ticks(3.6);
/** How far it swings to the sides. */
const SWING = 12;
const BOX = 12, CHUTE = 24;

const CARDBOARD = '#c08a52', FOLD = '#83552f', TAPE = '#ecd6a8';

/**
 * A package on a small parachute. Catch it and get to the flag in the same try,
 * and whoever is inside joins. Fall, and it is gone this time.
 */
export class Package implements Encounter {
  readonly way = 'package';
  readonly who;
  near = false;
  gone = false;
  /** Ticks since it is on its way. */
  private tick = 0;
  private from = 0;
  private player: Readonly<PlayerState> | null = null;

  constructor(private readonly setting: Pick<Setting, 'who' | 'place' | 'explain'>) { this.who = setting.who; }

  restart(from = 0): void { this.near = false; this.tick = 0; this.from = from; this.player = null; }

  /** Where the box is, by the ticks since it is on its way. */
  box(tick: number): Rect {
    const { place } = this.setting, end = { x: place.x + (PLAYER_W - BOX) / 2, y: place.y + PLAYER_H - BOX }, from = -BOX;
    const t = Math.max(0, Math.min(1, (tick - COMES) / (LANDS - COMES)));
    return { x: end.x + Math.sin(t * Math.PI * 3) * SWING * (1 - t), y: from + (end.y - from) * t, w: BOX, h: BOX };
  }

  step(player: Readonly<PlayerState>, now: number): void {
    const tick = this.tick = now - this.from;
    this.player = player;
    if (!this.near && tick >= COMES && !player.dead && overlaps(playerRect(player), this.box(tick))) this.near = true;
  }

  /** Whoever dies before it even came gets it in the next try. */
  died(): boolean { this.gone = this.tick >= COMES; return !this.gone; }

  front(g: CanvasRenderingContext2D, view: View): void {
    const { tick, player, near, setting: { explain } } = this;
    if (near && player) {
      if (player.dead) return;
      // on the back, where it wobbles along
      const x = Math.round(player.x) + (player.facing > 0 ? -BOX + 2 : PLAYER_W - 2), y = Math.round(player.y) - 3;
      drawBox(g, { x, y }, view);
      if (explain) label(g, 'Now to the flag', player.x + PLAYER_W / 2, player.y - 26);
      return;
    }
    if (tick < COMES) return;
    const at = this.box(tick), x = Math.round(at.x), y = Math.round(at.y), landed = tick - LANDS;
    if (landed < ticks(0.3)) drawChute(g, x + BOX / 2, y, landed < 0 ? 1 : 1 - landed / ticks(0.3));
    drawBox(g, { x, y }, view);
    if (explain) label(g, 'Catch it', x + BOX / 2, landed < 0 ? y + BOX + 5 : y - 11);
  }
}

/** A cardboard box. Somebody looks out through the slit. */
function drawBox(g: CanvasRenderingContext2D, { x, y }: Vec, view: View): void {
  const put = (color: string, dx: number, dy: number, w: number, h: number): void => { g.fillStyle = color; g.fillRect(x + dx, y + dy, w, h); };
  put(T.outline, 0, -1, BOX, BOX + 1);
  put(CARDBOARD, 1, 0, BOX - 2, BOX - 1);
  put(TAPE, 5, 0, 2, 4);
  put(FOLD, 1, 3, 4, 1); put(FOLD, 7, 3, 4, 1); put(FOLD, 1, BOX - 2, BOX - 2, 1);
  put(COLOR.night, 2, 5, 8, 3);
  if (view.calm || view.time % 2.3 > 0.15) {
    const look = view.calm || view.time % 5 < 3 ? 0 : 1;
    put(COLOR.ink, 3 + look, 5, 2, 2); put(COLOR.ink, 6 + look, 5, 2, 2);
  }
}

/** The parachute above a box whose top middle is at (cx, top). `open`: 1 = full of air, 0 = flat. */
function drawChute(g: CanvasRenderingContext2D, cx: number, top: number, open: number): void {
  const half = CHUTE / 2, tall = Math.round(10 * open), crown = top - Math.round(9 * open) - tall;
  if (tall < 2) return;
  const wide = (row: number): number => Math.round(half * Math.sqrt(Math.max(0, 1 - ((tall - row) / (tall + 0.5)) ** 2)));
  g.fillStyle = T.line;
  for (let i = 0; i <= 8; i++) for (const side of [-1, 1]) g.fillRect(Math.round(cx + side * (half - 1 - (i / 8) * (half - 5))) - (side < 0 ? 0 : 1), crown + tall + Math.round((i / 8) * (top - crown - tall)), 1, 1);
  g.fillStyle = T.outline;
  for (let row = -1; row <= tall; row++) { const w = wide(Math.max(0, row)) + 1; g.fillRect(cx - w, crown + row, 2 * w, 1); }
  for (let row = 0; row < tall; row++) for (let x = -wide(row); x < wide(row); x++) {
    // four panels, seen from the side
    const panel = Math.floor(((x + 0.5) / (wide(row) || 1) + 1) * 2.5);
    g.fillStyle = panel % 2 ? COLOR.ink : CARDBOARD;
    g.fillRect(cx + x, crown + row, 1, 1);
  }
}
