import { COLS, HEIGHT, PLAYER_H, PLAYER_W, ROWS, TILE, WIDTH } from '../core/constants';
import { inGrid, overlaps, pieceRect, standIn } from '../core/geometry';
import type { Collider, InputFrame, Level, Piece, PlayerState, Tile } from '../core/types';
import { baseAt, mapById } from '../maps';
import { pieceDef } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import type { Marker } from './edit';

/** Something in the level that is probably a mistake. */
export interface Problem {
  at: number | Marker;
  /** For the level: a word or two. */
  short: string;
  /** For the panel: a sentence that follows the piece's name. */
  text: string;
}

const pieceColliders = (level: Level): Collider[] => createWorld(level).pieces.flatMap(rt => rt.def.colliders(rt));

/** Can a player stand in this tile when the level starts? */
function canStand(level: Level, colliders: readonly Collider[], t: Tile): boolean {
  const map = mapById(level.mapId), at = standIn(t), body = { ...at, w: PLAYER_W, h: PLAYER_H }, floor = (t.row + 1) * TILE;
  if (!inGrid(t.col, t.row) || baseAt(map, t.col, t.row) !== '.') return false;
  if (colliders.some(c => c.kind === 'solid' && overlaps(body, c))) return false;
  return '#='.includes(baseAt(map, t.col, t.row + 1))
    || colliders.some(c => c.kind !== 'hazard' && Math.abs(c.y - floor) < 1 && c.x < body.x + body.w && c.x + c.w > body.x);
}

/** Every tile the start or the goal can move to: on ground, and not on top of each other. */
export function standable(level: Level, which: Marker): Tile[] {
  const colliders = pieceColliders(level), other = level[which === 'start' ? 'goal' : 'start'], out: Tile[] = [];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (col === other.col && Math.abs(row - other.row) <= 1) continue;
    if (canStand(level, colliders, { col, row })) out.push({ col, row });
  }
  return out;
}

export function pieceProblem(level: Level, piece: Piece): Omit<Problem, 'at'> | null {
  if (!inGrid(piece.col, piece.row) || !inGrid(piece.col + piece.cols - 1, piece.row + piece.rows - 1)) {
    return { short: 'Outside', text: 'is outside the level' };
  }
  const map = mapById(level.mapId);
  let hit = '';
  for (let row = 0; row < piece.rows; row++) for (let col = 0; col < piece.cols; col++) hit += baseAt(map, piece.col + col, piece.row + row);
  if (/[#=]/.test(hit)) return { short: 'In the ground', text: 'overlaps the ground' };
  if (hit.includes('~')) return { short: 'In the void', text: 'overlaps the void' };
  return null;
}

/** Moving parts or a pull that go past the border. Often fine, so not a problem. */
export function reachesOut(piece: Piece): boolean {
  const r = pieceDef(piece.type).reach(piece);
  return r.x < 0 || r.y < 0 || r.x + r.w > WIDTH || r.y + r.h > HEIGHT;
}

export function problems(level: Level): Problem[] {
  const out: Problem[] = [], colliders = pieceColliders(level);
  for (const p of level.pieces) {
    const found = pieceProblem(level, p);
    if (found) out.push({ at: p.id, ...found });
  }
  for (const which of ['start', 'goal'] as const) {
    if (!canStand(level, colliders, level[which])) out.push({ at: which, short: 'No ground', text: 'has no ground to stand on' });
  }
  return out;
}

/** The part of a piece that can be seen, so a mark is visible even for one far outside. */
export function visibleRect(p: Piece) {
  const r = pieceRect(p), x = Math.min(Math.max(r.x, 0), WIDTH - TILE), y = Math.min(Math.max(r.y, 0), HEIGHT - TILE);
  return { x, y, w: Math.max(TILE, Math.min(r.x + r.w, WIDTH) - x), h: Math.max(TILE, Math.min(r.y + r.h, HEIGHT) - y) };
}

/** Play a list of inputs with the real physics: where the player is after each tick. */
export function replay(level: Level, inputs: readonly InputFrame[]): PlayerState[] {
  const world = createWorld(level), out: PlayerState[] = [{ ...world.player }];
  for (const input of inputs) {
    stepWorld(world, input);
    out.push({ ...world.player });
    if (world.player.dead || world.player.finished) break;
  }
  return out;
}

/** What is different, in words. Empty when nothing is. */
export function describeChange(before: Level, after: Level): string {
  const shapes = (l: Level) => l.pieces.map(p => JSON.stringify({ ...p, id: 0, origin: 0 }));
  const old = shapes(before), parts: string[] = [];
  const changed = shapes(after).filter(s => { const i = old.indexOf(s); if (i >= 0) old.splice(i, 1); return i < 0; }).length;
  if (after.pieces.length !== before.pieces.length) parts.push(`${after.pieces.length} pieces instead of ${before.pieces.length}`);
  else if (changed) parts.push(`${changed} ${changed === 1 ? 'piece' : 'pieces'} changed`);
  if (JSON.stringify([before.start, before.goal]) !== JSON.stringify([after.start, after.goal])) parts.push('start or goal moved');
  return parts.join(', ');
}
