import { COLS, HEIGHT, PLAYER_W, ROWS, TILE, WIDTH } from '../core/constants';
import { overlaps, pieceRect } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { Collider, Level, MapDef, ParamSpec, Piece, PieceDef, Rect, Rot, Tile } from '../core/types';
import { baseAt, mapById, mapColliders } from '../maps';
import { makePiece, occupied, pieceDef } from '../pieces';
import { probe, spansOf, type Span } from './probe';

/** Tiles kept free around the start and the goal. */
const around = (t: Tile, sides: number, up: number): Rect =>
  ({ x: (t.col - sides) * TILE, y: (t.row - up) * TILE, w: (2 * sides + 1) * TILE, h: (up + 1) * TILE });

/** A level under construction: knows what is where and what fits. */
export class Board {
  readonly map: MapDef;
  readonly pieces: Piece[];
  readonly base: readonly Collider[];
  readonly baseSpans: readonly Span[];
  /** Pieces that are off the board for now and will come back: their place stays free. */
  away: readonly Piece[] = [];
  constructor(readonly level: Level) {
    this.map = mapById(level.mapId);
    this.pieces = level.pieces;
    this.base = mapColliders(this.map);
    this.baseSpans = spansOf(this.base);
  }

  nextId(): number { return [...this.pieces, ...this.away].reduce((n, p) => Math.max(n, p.id), 0) + 1; }
  add(piece: Piece): Piece { piece.id = this.nextId(); this.pieces.push(piece); return piece; }
  /** Back to an earlier state. */
  reset(pieces: readonly Piece[]): void { this.pieces.splice(0, this.pieces.length, ...pieces); }
  remove(piece: Piece): void { this.pieces.splice(this.pieces.indexOf(piece), 1); }

  /** Solid things that never change: the base and simple blocks. */
  solids(): Collider[] {
    return [...this.base, ...this.pieces.flatMap(p => { const x = probe(p); return x.inert ? x.rest : []; })];
  }

  /** The ground the player stands on in this tile. */
  spanAt(t: Tile): Span | undefined {
    const x = t.col * TILE + (TILE - PLAYER_W) / 2, y = (t.row + 1) * TILE;
    return this.baseSpans.find(s => s.y === y && s.x0 <= x && s.x1 >= x);
  }

  /**
   * Free of the base, the other pieces, the start and the goal, on screen, and
   * attached if it has to be. Wind and pulls may blow over other things, but
   * not over the start and the goal.
   */
  fits(piece: Piece, ignore?: Piece): boolean {
    const def = pieceDef(piece.type), own = [pieceRect(piece), ...occupied(piece)];
    if (own.some(r => r.x < 0 || r.y < 0 || r.x + r.w > WIDTH || r.y + r.h > HEIGHT || !this.clearOfBase(r))) return false;
    const deadly = def.role !== 'support' || probe(piece).hazards.length > 0, reach = def.reach(piece);
    for (const t of [this.level.start, this.level.goal]) {
      const free = around(t, deadly ? 2 : 1, deadly ? 3 : 2);
      if (overlaps(reach, around(t, 1, 2)) || own.some(r => overlaps(r, free))) return false;
    }
    for (const p of [...this.pieces, ...this.away]) {
      if (p === ignore || p.id === ignore?.id) continue;
      const theirs = [pieceRect(p), ...occupied(p)];
      if (own.some(r => theirs.some(o => overlaps(r, o)))) return false;
    }
    return !def.needsSurface || this.attached(piece, ignore);
  }

  private clearOfBase(r: Rect): boolean {
    const c1 = Math.min(COLS - 1, Math.ceil((r.x + r.w) / TILE) - 1), r1 = Math.min(ROWS - 1, Math.ceil((r.y + r.h) / TILE) - 1);
    for (let row = Math.max(0, Math.floor(r.y / TILE)); row <= r1; row++) {
      for (let col = Math.max(0, Math.floor(r.x / TILE)); col <= c1; col++) if (baseAt(this.map, col, row) !== '.') return false;
    }
    return true;
  }

  /** Something that needs a surface has lost it. */
  loose(): boolean { return this.pieces.some(p => pieceDef(p.type).needsSurface && !this.attached(p)); }

  /** Is there something solid along the whole side it rests on? */
  attached(piece: Piece, ignore?: Piece): boolean {
    const r = pieceRect(piece), solids: Collider[] = [...this.base];
    for (const p of this.pieces) {
      if (p === piece || p.id === ignore?.id || pieceDef(p.type).needsSurface) continue;
      const x = probe(p);
      if (x.inert) solids.push(...x.rest);
    }
    const flat = piece.rot % 2 === 0, long = flat ? r.w : r.h;
    for (let at = 2; at < long; at += 4) {
      const spot = piece.rot === 0 ? { x: r.x + at, y: r.y + r.h } : piece.rot === 2 ? { x: r.x + at, y: r.y - 1 }
        : piece.rot === 1 ? { x: r.x - 1, y: r.y + at } : { x: r.x + r.w, y: r.y + at };
      const box = { ...spot, w: 1, h: 1 };
      if (!solids.some(c => (c.kind === 'solid' || (c.kind === 'oneway' && piece.rot === 0)) && overlaps(box, c))) return false;
    }
    return true;
  }
}

/** Sizes are given for rot 0 and 2; lying on its side a piece is as tall as it was wide. */
export function sizeRange(def: PieceDef, rot: Rot): { min: { cols: number; rows: number }; max: { cols: number; rows: number } } {
  const turn = (s: { cols: number; rows: number }) => (rot % 2 ? { cols: s.rows, rows: s.cols } : { ...s });
  return { min: turn(def.minSize ?? def.size), max: turn(def.maxSize ?? def.size) };
}

export interface Wish { col?: number; row?: number; cols?: number; rot?: Rot; origin?: Piece['origin'] }

/** A piece of this kind with its own size, direction and rhythm. */
export function variant(def: PieceDef, rng: Rng, difficulty: number, wish: Wish = {}): Piece {
  const rot = wish.rot ?? rng.pick(def.rotations ?? [0]);
  const { min, max } = sizeRange(def, rot);
  // wide things to stand on when it is easy, wide things to avoid when it is hard
  const big = def.role === 'support' ? 1 - difficulty * 0.8 : 0.3 + difficulty * 0.5;
  const size = (lo: number, hi: number, usual: number) => {
    const top = Math.max(lo, Math.min(hi, usual + 2));
    return Math.min(top, lo + Math.floor(Math.min(0.999, rng.next() * 0.6 + big * 0.4) * (top - lo + 1)));
  };
  const usual = rot % 2 ? { cols: def.size.rows, rows: def.size.cols } : def.size;
  const params: Record<string, number> = {};
  for (const p of def.params ?? []) {
    // the very ends of a range are for debug mode: they often mean "never" or "at once"
    const steps = Math.round((p.max - p.min) / p.step), edge = steps >= 5 ? Math.max(1, Math.round(steps * 0.06)) : 0;
    const any = rng.range(p.min, p.max), v = rng.chance(0.4) ? any : p.default + (any - p.default) * 0.5;
    const step = Math.max(edge, Math.min(steps - edge, Math.round((v - p.min) / p.step)));
    params[p.key] = steps ? Number((p.min + step * p.step).toFixed(4)) : p.min;
  }
  const cols = Math.max(min.cols, Math.min(max.cols, wish.cols ?? size(min.cols, max.cols, usual.cols)));
  const rows = rng.chance(0.7) ? Math.max(min.rows, Math.min(max.rows, usual.rows)) : size(min.rows, max.rows, usual.rows);
  return { id: 0, type: def.type, col: wish.col ?? 0, row: wish.row ?? 0, cols, rows, rot, params, origin: wish.origin ?? 'generated' };
}

const extents = new Map<string, ParamSpec[]>();
/**
 * The numbers that decide how much room a kind of piece takes: how far a dart
 * flies, how long an arm is. Worked out from the kind alone and never from the
 * piece at hand, or a level would depend on the levels made before it.
 */
function extentsOf(def: PieceDef): ParamSpec[] {
  let list = extents.get(def.type);
  if (!list) {
    const specs = def.params ?? [], usual = makePiece(def.type, 1, 12, 8);
    const room = (params: Record<string, number>) => JSON.stringify(occupied({ ...usual, params }));
    const all = (pick: (p: ParamSpec) => number) => Object.fromEntries(specs.map(p => [p.key, pick(p)]));
    const settings = [usual.params, all(p => p.max), all(p => p.min)];
    list = specs.filter(p => settings.some(s => room({ ...s, [p.key]: p.min }) !== room({ ...s, [p.key]: p.max })));
    extents.set(def.type, list);
  }
  return list;
}

/** Makes a piece fit by letting it reach less far. False when even that does not help. */
export function squeeze(board: Board, piece: Piece): boolean {
  if (board.fits(piece)) return true;
  const list = extentsOf(pieceDef(piece.type));
  if (!list.length) return false;
  for (const part of [0.5, 0.2]) {
    for (const p of list) {
      // offsets go both ways: smaller means closer to zero
      const small = p.min < 0 && p.max > 0 ? 0 : p.min, now = piece.params[p.key]!;
      const step = Math.round((small + (now - small) * part - p.min) / p.step);
      piece.params[p.key] = Number((p.min + Math.max(p.min < 0 ? 0 : 1, step) * p.step).toFixed(4));
    }
    if (board.fits(piece)) return true;
  }
  return false;
}
