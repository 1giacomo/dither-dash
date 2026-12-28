import { COLS, ROWS, TILE } from '../core/constants';
import { inGrid, overlaps } from '../core/geometry';
import type { Level, ParamSpec, Piece, PieceDef, Rot, Tile, Vec } from '../core/types';
import { baseAt, mapById } from '../maps';
import { makePiece, occupied, pieceDef } from '../pieces';

/**
 * Everything debug mode can do to a level. Each function returns a new level,
 * or the very same one when nothing changed. Pieces that were not touched keep
 * their identity, so their motion can carry on.
 */

export type Marker = 'start' | 'goal';
/** What is selected: a piece's id, the start, the goal or nothing. */
export type Selection = number | Marker | null;
/** Which edges a handle pulls: -1 left/top, 1 right/bottom, 0 neither. */
export interface Side { x: -1 | 0 | 1; y: -1 | 0 | 1 }
interface Size { cols: number; rows: number }

export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/** Allowed sizes. A quarter turn swaps width and height. */
export function limits(def: PieceDef<any>, rot: Rot): { min: Size; max: Size } {
  const min = def.minSize ?? def.size, max = def.maxSize ?? def.size;
  const turn = (s: Size): Size => (rot % 2 ? { cols: s.rows, rows: s.cols } : { cols: s.cols, rows: s.rows });
  return { min: turn(min), max: turn(max) };
}

export const fitParam = (spec: ParamSpec, value: number): number => clamp(value, spec.min, spec.max);

/** The closest size this kind of piece can have. */
export function fitSize(def: PieceDef<any>, rot: Rot, size: Size): Size {
  const { min, max } = limits(def, rot);
  return {
    cols: clamp(Math.round(size.cols), min.cols, Math.min(COLS, max.cols)),
    rows: clamp(Math.round(size.rows), min.rows, Math.min(ROWS, max.rows)),
  };
}

const intoGrid = <P extends Tile & Size>(p: P): P =>
  ({ ...p, col: clamp(p.col, 0, COLS - p.cols), row: clamp(p.row, 0, ROWS - p.rows) });

const sameShape = (a: Piece, b: Piece): boolean => JSON.stringify({ ...a, origin: 0 }) === JSON.stringify({ ...b, origin: 0 });
/** The same scenario, whoever placed the pieces. */
export const sameLevel = (a: Level, b: Level): boolean => a === b || (
  JSON.stringify({ ...a, pieces: 0 }) === JSON.stringify({ ...b, pieces: 0 }) &&
  a.pieces.length === b.pieces.length && a.pieces.every((p, i) => p === b.pieces[i] || sameShape(p, b.pieces[i]!)));

export const pieceById = (level: Level, id: Selection): Piece | undefined => level.pieces.find(p => p.id === id);

function change(level: Level, id: number, to: (p: Piece, def: PieceDef<any>) => Partial<Piece>): Level {
  const old = pieceById(level, id);
  if (!old) return level;
  const next: Piece = { ...old, ...to(old, pieceDef(old.type)), origin: 'edited' };
  return sameShape(old, next) ? level : { ...level, pieces: level.pieces.map(p => (p === old ? next : p)) };
}

// ── Placing ───────────────────────────────────────────────────────────────

const nextId = (level: Level): number => level.pieces.reduce((max, p) => Math.max(max, p.id), 0) + 1;

/** A new piece with its centre under `at`, kept inside the level. */
export function placed(level: Level, type: string, at: Vec): { level: Level; id: number } {
  const def = pieceDef(type), rot = def.rotations?.length && !def.rotations.includes(0) ? def.rotations[0]! : 0;
  const piece = makePiece(type, nextId(level), 0, 0, rot), size = fitSize(def, rot, rot % 2 ? { cols: piece.rows, rows: piece.cols } : piece);
  const col = Math.round(at.x / TILE - size.cols / 2), row = Math.round(at.y / TILE - size.rows / 2);
  return { level: { ...level, pieces: [...level.pieces, intoGrid({ ...piece, ...size, col, row, origin: 'edited' })] }, id: piece.id };
}

const cover = (p: Tile & Size): Tile[] =>
  Array.from({ length: p.cols * p.rows }, (_, i) => ({ col: p.col + (i % p.cols), row: p.row + Math.floor(i / p.cols) }));

/** Nothing in the way: all tiles are in the grid, off the base and not taken by a piece. */
export function isFree(level: Level, spot: Tile & Size): boolean {
  const map = mapById(level.mapId);
  return cover(spot).every(t => inGrid(t.col, t.row) && baseAt(map, t.col, t.row) === '.')
    && !level.pieces.some(p => spot.col < p.col + p.cols && spot.col + spot.cols > p.col && spot.row < p.row + p.rows && spot.row + spot.rows > p.row);
}

/**
 * The spot closest to `near` where the piece and its moving parts are in nobody's
 * way. If there is none, one where only its tiles are free. If the level is full, `near`.
 */
export function freeSpot(level: Level, piece: Piece, near: Tile): Tile {
  const { cols, rows } = piece, spots: Tile[] = [], taken = level.pieces.flatMap(occupied);
  for (let row = 0; row <= ROWS - rows; row++) for (let col = 0; col <= COLS - cols; col++) {
    if (isFree(level, { col, row, cols, rows })) spots.push({ col, row });
  }
  const distance = (t: Tile) => Math.hypot(t.col - near.col, t.row - near.row);
  spots.sort((a, b) => distance(a) - distance(b));
  return spots.find(t => !occupied({ ...piece, ...t }).some(a => taken.some(b => overlaps(a, b)))) ?? spots[0] ?? near;
}

/** A copy next to the original. */
export function duplicated(level: Level, id: number): { level: Level; id: number } | null {
  const old = pieceById(level, id);
  if (!old) return null;
  const spot = freeSpot(level, old, { col: old.col + old.cols, row: old.row });
  const copy: Piece = intoGrid({ ...old, params: { ...old.params }, id: nextId(level), ...spot, origin: 'edited' });
  return { level: { ...level, pieces: [...level.pieces, copy] }, id: copy.id };
}

export const removed = (level: Level, id: number): Level =>
  pieceById(level, id) ? { ...level, pieces: level.pieces.filter(p => p.id !== id) } : level;

export const cleared = (level: Level): Level => (level.pieces.length ? { ...level, pieces: [] } : level);

// ── Changing one piece ────────────────────────────────────────────────────

export const moved = (level: Level, id: number, col: number, row: number): Level =>
  change(level, id, p => { const to = intoGrid({ ...p, col, row }); return { col: to.col, row: to.row }; });

/** Pull an edge or a corner to `at`. The opposite side stays where it is. */
export function resized(level: Level, id: number, side: Side, at: Vec): Level {
  return change(level, id, (p, def) => {
    const x = clamp(Math.round(at.x / TILE), 0, COLS), y = clamp(Math.round(at.y / TILE), 0, ROWS);
    const right = p.col + p.cols, bottom = p.row + p.rows;
    const size = fitSize(def, p.rot, {
      cols: side.x < 0 ? right - x : side.x > 0 ? x - p.col : p.cols,
      rows: side.y < 0 ? bottom - y : side.y > 0 ? y - p.row : p.rows,
    });
    const to = intoGrid({ ...p, ...size, col: side.x < 0 ? right - size.cols : p.col, row: side.y < 0 ? bottom - size.rows : p.row });
    return { col: to.col, row: to.row, ...size };
  });
}

export const withSize = (level: Level, id: number, size: Partial<Size>): Level =>
  change(level, id, (p, def) => {
    const { col, row, cols, rows } = intoGrid({ ...p, ...fitSize(def, p.rot, { cols: p.cols, rows: p.rows, ...size }) });
    return { col, row, cols, rows };
  });

/** The next allowed rotation, turning around the middle. */
export function rotated(level: Level, id: number, turn: 1 | -1): Level {
  return change(level, id, (p, def) => {
    const all = def.rotations ?? [0], at = all.indexOf(p.rot);
    const rot = all[at < 0 ? 0 : (at + turn + all.length) % all.length]!;
    if ((rot - p.rot) % 2 === 0) return { rot };
    const half = Math.trunc((p.cols - p.rows) / 2);
    const { col, row, cols, rows } = intoGrid({ col: p.col + half, row: p.row - half, cols: p.rows, rows: p.cols });
    return { rot, col, row, cols, rows };
  });
}

export const withParam = (level: Level, id: number, key: string, value: number): Level =>
  change(level, id, (p, def) => {
    const spec = def.params?.find(s => s.key === key);
    return spec && Number.isFinite(value) ? { params: { ...p.params, [key]: fitParam(spec, value) } } : {};
  });

/** Another kind of piece in the same place. Things on a surface stay on that surface. */
export function swapped(level: Level, id: number, type: string): Level {
  return change(level, id, (p, old) => {
    if (type === p.type) return {};
    const def = pieceDef(type), all = def.rotations ?? [0], rot = all.includes(p.rot) ? p.rot : all[0]!;
    const size = fitSize(def, rot, (rot - p.rot) % 2 ? { cols: p.rows, rows: p.cols } : p);
    const rests = old.needsSurface || def.needsSurface;
    const { col, row } = intoGrid({
      ...size,
      col: rests && p.rot === 3 ? p.col + p.cols - size.cols : p.col,
      row: rests && p.rot === 0 ? p.row + p.rows - size.rows : p.row,
    });
    return { type, rot, ...size, col, row, params: makePiece(type, id, 0, 0).params };
  });
}

// ── Start and goal ────────────────────────────────────────────────────────

export const withMarker = (level: Level, which: Marker, to: Tile): Level =>
  level[which].col === to.col && level[which].row === to.row ? level : { ...level, [which]: { col: to.col, row: to.row } };

export function nearest(spots: readonly Tile[], at: Vec): Tile | undefined {
  const far = (t: Tile) => Math.hypot((t.col + 0.5) * TILE - at.x, (t.row + 0.5) * TILE - at.y);
  return spots.reduce<Tile | undefined>((best, t) => (!best || far(t) < far(best) ? t : best), undefined);
}

/** The next spot in a direction. Straight ahead counts for more than off to the side. */
export function nextSpot(spots: readonly Tile[], from: Tile, dx: number, dy: number): Tile | undefined {
  const cost = (t: Tile) => {
    const col = t.col - from.col, row = t.row - from.row, ahead = col * dx + row * dy;
    return ahead > 0 ? ahead + Math.abs(col * dy + row * dx) * 2 : Infinity;
  };
  return spots.filter(t => cost(t) < Infinity).reduce<Tile | undefined>((best, t) => (!best || cost(t) < cost(best) ? t : best), undefined);
}
