import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE, WIDTH } from '../../core/constants';
import type { Level, PlayerState, View } from '../../core/types';
import { frameOf } from '../../characters/creature';
import { poseOf } from '../../characters/pose';
import { bayer } from '../../design/dither';
import { T } from '../../design/theme';
import { baseAt, mapById } from '../../maps';
import { createPlayer } from '../../sim/world';
import { ticks, type Encounter, type Setting } from './encounter';
import { drawFar, label } from './looks';

const COMES = ticks(1);
/** Runs for a while, stops and looks over, runs on. In whole ticks, so that nothing jumps where one ends. */
const RUN = ticks(1.7), PAUSE = ticks(1), CYCLE = RUN + PAUSE;
/** px beyond the edges where nothing of them shows any more. */
const OUT = 24;
/** How long they can be seen: enough for a good run of somebody who doesn't know the level yet. */
const visible = (seconds: number): number => Math.max(8, Math.min(18, seconds * 1.9 + 3));

/**
 * Somebody runs through the scenery behind the level. Win this try before they
 * are gone, and they join. Otherwise they come again another time.
 */
export class Stranger implements Encounter {
  readonly way = 'stranger';
  readonly who;
  near = false;
  gone = false;
  private tick = 0;
  private from = 0;
  private player: Readonly<PlayerState> | null = null;
  /** The last tick they can be seen. */
  readonly leaves: number;
  private readonly side: 1 | -1;
  private readonly ground: number;

  constructor(private readonly setting: Pick<Setting, 'who' | 'level' | 'seconds' | 'explain'>) {
    const { level, seconds } = setting;
    this.who = setting.who;
    this.leaves = COMES + ticks(visible(seconds));
    // the same way as the player: it is a race
    this.side = level.start.col <= level.goal.col ? 1 : -1;
    this.ground = clearing(level);
  }

  restart(from = 0): void { this.near = false; this.tick = 0; this.from = from; this.player = null; }

  /** How far across the picture they are, and whether they are running right now. */
  at(tick: number): { x: number; running: boolean } {
    const ran = (t: number): number => Math.floor(t / CYCLE) * RUN + Math.min(RUN, t % CYCLE);
    const t = Math.max(0, tick - COMES), done = Math.min(1, ran(t) / ran(this.leaves - COMES));
    const x = -OUT + done * (WIDTH + 2 * OUT);
    return { x: this.side > 0 ? x : WIDTH - x, running: t % CYCLE < RUN };
  }

  step(player: Readonly<PlayerState>, now: number): void {
    const tick = this.tick = now - this.from;
    this.player = player;
    this.near = tick >= COMES && tick < this.leaves;
    if (tick >= this.leaves) this.gone = true;
  }

  died(): boolean { this.gone = this.tick >= COMES; return !this.gone; }

  behind(g: CanvasRenderingContext2D, view: View): void {
    if (!this.near) return;
    const { who, side, ground, player } = this, { x, running } = this.at(this.tick);
    const facing = running || !player ? side : player.x + PLAYER_W / 2 < x ? -1 : 1;
    const state = { ...createPlayer({ x: x * side, y: 0 }), grounded: true, ...(running ? { vx: 150, running: true } : {}) };
    // a bit of ground far away, that goes along
    g.fillStyle = T.line;
    for (let i = -13; i < 13; i++) for (let j = 0; j < 2; j++) { const at = Math.round(x) + i; if (bayer(at & 7, j) < 0.6 - Math.abs(i) / 26) g.fillRect(at, ground + j, 1, 1); }
    drawFar(g, frameOf(who, poseOf(state, view, who.legs, who.offset)), x, ground - 1, facing);
    if (this.setting.explain && this.tick < COMES + ticks(6)) label(g, 'Win before they are gone', x, ground - PLAYER_H - 8, T.edge);
  }
}

/** The height at which the least of the level is in the way: y of the ground they run on. */
export function clearing(level: Level): number {
  const map = mapById(level.mapId);
  let best = 0, most = -1;
  for (let row = Math.floor(ROWS * 0.3); row <= Math.floor(ROWS * 0.75); row++) {
    let free = 0;
    for (let col = 0; col < COLS; col++) if (baseAt(map, col, row) === '.' && baseAt(map, col, row - 1) === '.') free++;
    for (const p of level.pieces) if (p.row <= row && p.row + p.rows > row - 1) free -= p.cols;
    // lower looks more like ground
    if (free + row * 0.4 > most) { most = free + row * 0.4; best = row; }
  }
  return (best + 1) * TILE - 2;
}
