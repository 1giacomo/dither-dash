import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps, playerRect, standIn } from '../core/geometry';
import type { Level, Rect, Vec, View, World } from '../core/types';
import { ditherRect } from '../design/dither';
import { COLOR } from '../design/palette';
import { thumb, ticksIn } from '../editor/thumb';
import { mapById, mapColliders } from '../maps';
import { occupied, pieceDef } from '../pieces';
import { byWeight } from './encounters/often';
import { label } from './encounters/looks';
import { pieceRarityOf, stock, type PieceRarity } from './stock';

/** Rounds it has to be brought through, one after the other. The last of them is the last one on that map. */
export const WINS = 4;
/** How likely a piece is, compared with the others, and how often the one that got away last time is there again. */
const RARITY: Record<PieceRarity, number> = { common: 6, odd: 3, rare: 1 }, AGAIN = 0.5;
/** The picture of it, without the frame. */
const W = 24, H = 16;
/**
 * Where it follows: this far behind the player and above the top of their head, so
 * that it never hides them, not even when they turn around. And the part of the way
 * there that it covers in each picture.
 */
const BEHIND = 22, ABOVE = 14, FOLLOWS = 0.18;
/** How high above the feet it may wait: all within a jump. */
const HEIGHTS = [44, 38, 50, 32];

/** A piece on its way, as a run remembers it. */
export interface Kept { type: string; won: number }

/**
 * A piece to win. On every map that stays long enough, one waits above the start
 * when four rounds are left. Jump into it and it follows you; walk away and it
 * stays there. Whoever wins those four rounds without falling may place it from
 * then on (stock.ts). It is only drawn: the simulation, the solver and the levels
 * never hear of it. That the map stays for exactly that long is up to the
 * director, see `hold` there.
 */
export class Loot {
  /** offered: waiting above the start. with: following the player. */
  state: 'none' | 'offered' | 'with' = 'none';
  /** Which one is there, or will be on this map. null = none, or not any more. */
  private type: string | null = null;
  /** Rounds behind it. */
  private wins = 0;
  private missed: string | null = null;
  private at: Vec = { x: 0, y: 0 };
  /** The level it waits in. */
  private level: Level | null = null;
  private picture: { type: string; canvas: HTMLCanvasElement; paint(view: View): void } | null = null;

  constructor(private readonly from: { missing(): readonly string[] } = stock, private readonly random: () => number = Math.random) {}

  /** Is there one right now, waiting or with the player? */
  get here(): boolean { return this.state !== 'none'; }
  /** For remembering a run. null = there is none with the player. */
  get kept(): Kept | null { return this.state === 'with' && this.type ? { type: this.type, won: this.wins } : null; }
  /** Goes on with that one, or with none at all. */
  resume(kept: Kept | null): void {
    const good = kept && this.from.missing().includes(kept.type) ? kept : null;
    this.state = good ? 'with' : 'none';
    this.type = good?.type ?? null;
    this.wins = good?.won ?? 0;
    this.at = { x: -99, y: -99 }; // comes along with the first picture
  }

  /**
   * A round begins. `fresh`: on another map. `left`: rounds this map will probably
   * stay, this one included. True: a piece is there now, and the map has to stay
   * for exactly as many rounds as it takes.
   */
  arrive(level: Level, fresh: boolean, left: number): boolean {
    if (fresh) { this.resume(null); this.type = this.choose(); }
    // one round more than planned is fine, when there was no room for it or the player was slower than usual
    if (this.here || left > WINS || left < (fresh ? WINS : WINS - 1)) return false;
    return this.offer(level);
  }
  /** Puts it there now, if there is one and room for it. */
  offer(level: Level, type = this.type): boolean {
    const at = type && place(level);
    if (!at) return false;
    this.state = 'offered';
    this.type = type;
    this.wins = 0;
    this.at = at;
    this.level = level;
    return true;
  }
  /**
   * Once for each picture, also while everything stands still. The level may
   * look different now: there was some help, or somebody builds. When something
   * stands in its place it moves over, or stays right on top of that.
   */
  look(level: Level): void {
    if (this.state !== 'offered' || level === this.level) return;
    this.level = level;
    this.at = place(level, this.at) ?? this.at;
  }

  /** A round is won. Returns the piece that is yours now. Whoever left it behind won't see it again on this map. */
  won(): string | null {
    const { type } = this;
    if (this.state === 'offered') this.gone();
    if (this.state !== 'with' || ++this.wins < WINS) return null;
    this.resume(null);
    this.missed = null;
    return type;
  }
  /** The player fell or left. True when there was one to lose; it breaks where it is. */
  lose(): boolean {
    if (this.state !== 'with') return false;
    const { at } = this;
    this.gone();
    this.at = at;
    return true;
  }
  private gone(): void { this.missed = this.type; this.resume(null); }

  private choose(): string | null {
    const missing = this.from.missing(), { missed } = this;
    if (missed && missing.includes(missed) && this.random() < AGAIN) return missed;
    return byWeight(missing.map(type => [type, RARITY[pieceRarityOf(type) ?? 'common']] as const), this.random) ?? null;
  }

  /** Once for each picture. True when the player has just taken it along. */
  follow(world: World): boolean {
    const p = world.player, taken = this.state === 'offered' && !p.dead && overlaps(playerRect(p), this.box);
    if (taken) this.state = 'with';
    if (this.state !== 'with') return false;
    const to = { x: p.x + PLAYER_W / 2 - p.facing * BEHIND, y: p.y - ABOVE }, far = Math.abs(to.x - this.at.x) + Math.abs(to.y - this.at.y);
    // another round, or a portal: it is there at once
    if (far > 160) this.at = to;
    else this.at = { x: this.at.x + (to.x - this.at.x) * FOLLOWS, y: this.at.y + (to.y - this.at.y) * FOLLOWS };
    return taken;
  }
  /** A little bigger than it looks: nobody should miss it by a pixel. */
  private get box(): Rect { return { x: this.at.x - W / 2, y: this.at.y - H / 2 + 2, w: W, h: H - 2 }; }
  get spot(): Readonly<Vec> { return this.at; }

  // ── Drawing ─────────────────────────────────────────────────────────────

  /** Small and in a golden frame, so that nobody takes it for a part of the level. */
  draw(g: CanvasRenderingContext2D, view: View): void {
    const { state, type } = this;
    if (state === 'none' || !type) return;
    const bob = view.calm ? 0 : Math.round(Math.sin(view.time * 4) * 2), x = Math.round(this.at.x - W / 2), y = Math.round(this.at.y - H / 2) + bob;
    const box = (color: string, grow: number) => { g.fillStyle = color; g.fillRect(x - grow, y - grow, W + 2 * grow, H + 2 * grow); };
    for (const [grow, amount] of [[8, 0.08], [5, 0.2]] as const) ditherRect(g, { x: x - grow, y: y - grow, w: W + 2 * grow, h: H + 2 * grow }, COLOR.gold, amount);
    box(COLOR.night, 2); box(COLOR.gold, 1); box(COLOR.night, 0);
    if (this.picture?.type !== type) this.picture = { type, ...picture(type) };
    this.picture.paint(view);
    const { canvas } = this.picture;
    g.save();
    g.imageSmoothingEnabled = false; // whole steps smaller: hard pixels, never blurred ones
    g.drawImage(canvas, 0, 0, canvas.width, canvas.height, x, y, W, H);
    g.restore();
    if (state === 'offered') label(g, pieceDef(type).name, x + W / 2, y - 11, COLOR.gold);
  }
  /** How far it has come: one dot for each round. */
  drawCount(g: CanvasRenderingContext2D, x: number, y: number): void {
    if (this.state !== 'with') return;
    g.fillStyle = COLOR.night;
    g.fillRect(x - 3, y - 3, WINS * 5 + 4, 9);
    for (let i = 0; i < WINS; i++) {
      g.fillStyle = i < this.wins ? COLOR.gold : COLOR.line;
      g.fillRect(x + i * 5, y, 3, 3);
    }
  }
}

/** Moving like in the game, and as many whole steps bigger than its frame as it needs to fit. */
function picture(type: string): { canvas: HTMLCanvasElement; paint(view: View): void } {
  const def = pieceDef(type), { cols, rows } = def.size, steps = Math.max(1, Math.ceil(Math.max(cols * TILE / W, rows * TILE / H)));
  const { canvas, draw } = thumb(def, W * steps, H * steps);
  let last: number | null = null;
  return { canvas, paint(view) { draw(view, last === null || view.calm ? 0 : ticksIn(Math.max(0, view.time - last))); last = view.time; } };
}

/** Above the start, where nothing is in the way and one jump is enough. Null: there is no such place. `keep`: rather where it is. */
export function place(level: Level, keep?: Vec): Vec | null {
  const { x, y } = standIn(level.start), feet = y + PLAYER_H, cx = x + PLAYER_W / 2;
  const solid: Rect[] = [...mapColliders(mapById(level.mapId)), ...level.pieces.flatMap(occupied)];
  for (const up of keep ? [feet - keep.y, ...HEIGHTS] : HEIGHTS) {
    // the whole way up has to be free, not only the place itself
    const way = { x: x - 2, y: feet - up - TILE / 2, w: PLAYER_W + 4, h: up + TILE / 2 - 1 };
    if (way.y > 4 && !solid.some(s => overlaps(s, way))) return { x: cx, y: feet - up };
  }
  return null;
}
