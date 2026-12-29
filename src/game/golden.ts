import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps, playerRect, standIn } from '../core/geometry';
import type { Level, Rect, Vec, View, World } from '../core/types';
import { ditherRect } from '../design/dither';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';
import { mapById, mapColliders } from '../maps';
import { occupied } from '../pieces';

/** Levels it has to be brought through. */
export const LEVELS = 5;
/** How often one waits at a start, and the first round in which one may. */
const CHANCE = 1 / 9, FROM_ROUND = 4;
/** Size of the pixel, how far behind it follows (in pictures), and how high above the feet it may wait: all within a jump. */
const SIZE = 5, BEHIND = 14, HEIGHTS = [44, 38, 50, 32];

/**
 * The golden pixel. Now and then one floats above the start. Jump into it and it
 * follows you; walk away and it stays there. Whoever brings it through five
 * levels without falling keeps it. It is only drawn: the simulation, the solver
 * and the levels never hear of it.
 */
export class Golden {
  /** offered: waiting above the start. with: following the player. */
  state: 'none' | 'offered' | 'with' = 'none';
  /** Levels behind it. */
  levels = 0;
  private at: Vec = { x: 0, y: 0 };
  private trail: Vec[] = [];

  constructor(private random: () => number = Math.random) {}

  /** For remembering a run: how far it has come, null = there is none. */
  get kept(): number | null { return this.state === 'with' ? this.levels : null; }
  resume(kept: number | null): void {
    this.state = kept === null ? 'none' : 'with';
    this.levels = kept ?? 0;
    this.trail = [];
  }

  /** Another level, or the same one changed. `may`: one may turn up here. */
  arrive(level: Level, round: number, may = true): void {
    this.trail = [];
    if (this.state === 'offered') this.state = 'none'; // left behind
    if (this.state !== 'none' || !may || round < FROM_ROUND || this.random() >= CHANCE) return;
    const at = place(level);
    if (!at) return;
    this.state = 'offered';
    this.levels = 0;
    this.at = at;
  }
  /** One level further. True: it is yours. */
  won(): boolean {
    if (this.state !== 'with' || ++this.levels < LEVELS) return false;
    this.state = 'none';
    return true;
  }
  /** The player fell or left. True when there was one to lose; it breaks where it is. */
  lose(): boolean {
    const had = this.state === 'with';
    if (had) this.state = 'none';
    this.trail = [];
    return had;
  }

  /** Once for each picture. True when the player has just taken it along. */
  follow(world: World): boolean {
    const p = world.player, taken = this.state === 'offered' && !p.dead && overlaps(playerRect(p), this.box);
    if (taken) { this.state = 'with'; this.levels = 0; this.trail = []; }
    if (this.state !== 'with') return false;
    this.trail.push({ x: p.x + PLAYER_W / 2 - p.facing * 9, y: p.y + 1 });
    if (this.trail.length > BEHIND) this.trail.shift();
    this.at = this.trail[0]!;
    return taken;
  }
  /** A little bigger than it looks: nobody should miss it by a pixel. */
  private get box(): Rect { return { x: this.at.x - 6, y: this.at.y - 6, w: 12, h: 12 }; }
  get spot(): Readonly<Vec> { return this.at; }

  draw(g: CanvasRenderingContext2D, { time, calm }: View): void {
    if (this.state === 'none') return;
    const bob = calm ? 0 : Math.round(Math.sin(time * 4) * 2), x = Math.round(this.at.x - SIZE / 2), y = Math.round(this.at.y - SIZE / 2) + bob;
    for (const [grow, amount] of [[7, 0.08], [4, 0.2]] as const) ditherRect(g, { x: x - grow, y: y - grow, w: SIZE + grow * 2, h: SIZE + grow * 2 }, COLOR.gold, amount);
    const px = (color: string, dx: number, dy: number, w: number, h: number) => { g.fillStyle = color; g.fillRect(x + dx, y + dy, w, h); };
    px(T.outline, -1, -1, SIZE + 2, SIZE + 2);
    px(COLOR.gold, 0, 0, SIZE, SIZE);
    px(COLOR.ink, 0, 0, 2, 2);
    px(COLOR.orange, SIZE - 1, 1, 1, SIZE - 1);
    px(COLOR.orange, 1, SIZE - 1, SIZE - 1, 1);
    if (!calm) for (let i = 0; i < 3; i++) { // it glitters
      const beat = Math.floor(time * 6 + i * 0.33), a = noise(i, beat) * 14 - 5, b = noise(beat, i) * 14 - 5;
      px(COLOR.ink, Math.round(a), Math.round(b), 1, 1);
    }
  }
  /** How far it has come: one dot for each level. */
  drawCount(g: CanvasRenderingContext2D, x: number, y: number): void {
    if (this.state !== 'with') return;
    g.fillStyle = COLOR.night;
    g.fillRect(x - 3, y - 3, LEVELS * 5 + 4, 9);
    for (let i = 0; i < LEVELS; i++) {
      g.fillStyle = i < this.levels ? COLOR.gold : COLOR.line;
      g.fillRect(x + i * 5, y, 3, 3);
    }
  }
}

/** Above the start, where nothing is in the way and one jump is enough. Null: there is no such place. */
export function place(level: Level): Vec | null {
  const { x, y } = standIn(level.start), feet = y + PLAYER_H, cx = x + PLAYER_W / 2;
  const solid: Rect[] = [...mapColliders(mapById(level.mapId)), ...level.pieces.flatMap(occupied)];
  for (const up of HEIGHTS) {
    // the whole way up has to be free, not only the place itself
    const way = { x: x - 2, y: feet - up - TILE / 2, w: PLAYER_W + 4, h: up + TILE / 2 - 1 };
    if (way.y > 4 && !solid.some(s => overlaps(s, way))) return { x: cx, y: feet - up };
  }
  return null;
}
