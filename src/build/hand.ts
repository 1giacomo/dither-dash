import { HEIGHT, TILE, WIDTH } from '../core/constants';
import type { Level, Piece, Rot, Vec } from '../core/types';
import { makePiece, pieceDef } from '../pieces';
import { fits, freeId, pieceAt, rebuilt, type Site } from './level';

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** How far in front of the player the hand begins, in px. */
const AHEAD = 48;

/** What may be done with a piece that is there. away: it is not one of yours, so it can go but not move. fixed: it belongs to the map. */
export type Allowed = 'move' | 'away' | 'fixed';

/**
 * The hand that builds: it points somewhere, and holds a piece that is not there
 * yet. Every change is a new level, put into the running game right away.
 */
export class Hand {
  at: Vec = { x: 0, y: 0 };
  /** Which piece on the shelf. */
  index = 0;
  /** Taken up from the level, and the level as it was with it. */
  private taken: { piece: Piece; before: Level } | null = null;
  private rot: Rot = 0;
  /** Levels to go back to. */
  private past: Level[] = [];

  /** `shelf`: the types one may place, in their order. */
  constructor(private readonly site: Site, private readonly shelf: () => readonly string[]) {}

  /** Building begins: at the mouse, or right in front of the player. */
  begin(at?: Vec): void {
    const { x, y, facing } = this.site.world.player;
    this.taken = null; this.past = []; this.rot = 0;
    this.index = clamp(this.index, 0, this.shelf().length - 1);
    this.point(at ?? { x: x + 5 + facing * AHEAD, y: y + 7 });
  }
  /** This type, at the next free place from where the hand points, and nowhere below `low`. Free also of what only passes by: the hand would point at that. */
  offer(type: string, low = HEIGHT): void {
    this.choose(Math.max(0, this.shelf().indexOf(type)));
    const { x } = this.at, y = Math.min(this.at.y, low), far = Math.max(WIDTH, HEIGHT) / TILE / 2, tries: Vec[] = [];
    for (let c = -far; c <= far; c++) for (let r = -far; r <= far; r++) tries.push({ x: c * TILE, y: r * TILE });
    for (const by of tries.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))) {
      this.point({ x: x + by.x, y: y + by.y });
      if (this.at.y <= low && this.fits && !this.under) return;
    }
    this.point({ x, y });
  }
  /** Building is over: what is still in the hand goes back to where it was. */
  end(): void { this.putBack(); }

  // ── Where ───────────────────────────────────────────────────────────────
  point({ x, y }: Vec): void { this.at = { x: clamp(x, 2, WIDTH - 2), y: clamp(y, 2, HEIGHT - 2) }; }
  /** Whole tiles, for the keyboard and the cross. Counted from where the piece is, as the hand may be anywhere in a tile. */
  step(cols: number, rows: number): void {
    const { at, under, piece } = this, tile = (from: number, size: number, hand: number) => (under ? Math.floor(hand / TILE) : from + Math.ceil(size / 2) - 1);
    this.point({ x: (tile(piece.col, piece.cols, at.x) + cols + 0.5) * TILE, y: (tile(piece.row, piece.rows, at.y) + rows + 0.5) * TILE });
  }

  // ── What ────────────────────────────────────────────────────────────────
  get type(): string { return this.taken?.piece.type ?? this.shelf()[this.index] ?? this.shelf()[0]!; }
  /** It was taken up from the level, so it is not one from the shelf. */
  get carries(): boolean { return this.taken !== null; }
  get canTurn(): boolean { return (pieceDef(this.type).rotations?.length ?? 0) > 1; }
  get canUndo(): boolean { return this.carries || this.past.length > 0; }
  /** The one that would be placed, right where it would be. */
  get piece(): Piece {
    const { type, at, taken } = this, turns = pieceDef(type).rotations ?? [0], rot = turns.includes(this.rot) ? this.rot : turns[0]!;
    const made = taken?.piece ?? makePiece(type, freeId(this.site.level), 0, 0), on = (rot - made.rot) % 2 !== 0;
    const cols = on ? made.rows : made.cols, rows = on ? made.cols : made.rows;
    return {
      ...made, rot, cols, rows,
      col: clamp(Math.round(at.x / TILE - cols / 2), 0, WIDTH / TILE - cols), row: clamp(Math.round(at.y / TILE - rows / 2), 0, HEIGHT / TILE - rows),
    };
  }
  /** What the hand points at. Nothing while it carries something. */
  get under(): Piece | null { return this.taken ? null : pieceAt(this.site, this.at); }
  allowed(piece: Piece): Allowed { return pieceDef(piece.type).home ? 'fixed' : this.shelf().includes(piece.type) ? 'move' : 'away'; }
  get fits(): boolean { return fits(this.site, this.piece); }

  /** Another piece from the shelf. */
  pick(by: number): void { this.choose(this.index + by); }
  choose(index: number): void {
    const n = this.shelf().length;
    this.putBack();
    this.index = ((index % n) + n) % n;
  }
  turn(by: 1 | -1 = 1): void {
    const turns = pieceDef(this.type).rotations;
    if (!turns || turns.length < 2) return;
    this.rot = turns[(Math.max(0, turns.indexOf(this.piece.rot)) + by + turns.length) % turns.length]!;
  }

  // ── Building ────────────────────────────────────────────────────────────
  /** Take up what is there, or put down what is in the hand. False when that is not possible. */
  act(): 'took' | 'put' | false {
    const { under, site, taken } = this;
    if (under) {
      if (this.allowed(under) !== 'move') return false;
      this.taken = { piece: under, before: site.level };
      this.rot = under.rot;
      site.swap(rebuilt(site.level, site.level.pieces.filter(p => p !== under)));
      return 'took';
    }
    const { piece } = this;
    if (!fits(site, piece)) return false;
    this.taken = null;
    this.past.push(taken?.before ?? site.level);
    site.swap(rebuilt(site.level, [...site.level.pieces, piece]));
    return 'put';
  }
  /** Away with what is in the hand, or under it. False when it has to stay. */
  away(): boolean {
    const { taken, under, site } = this;
    if (taken) { this.taken = null; this.past.push(taken.before); return true; }
    if (!under || this.allowed(under) === 'fixed') return false;
    this.past.push(site.level);
    site.swap(rebuilt(site.level, site.level.pieces.filter(p => p !== under)));
    return true;
  }
  /** Back by one change. */
  undo(): boolean {
    if (this.taken) { this.putBack(); return true; }
    const before = this.past.pop();
    if (before) this.site.swap(before);
    return !!before;
  }
  private putBack(): void {
    if (this.taken) this.site.swap(this.taken.before);
    this.taken = null;
  }
}
