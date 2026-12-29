import { HEIGHT, PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import { overlaps, playerRect } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { InputFrame, Level, Piece, PieceDef, Rect, Vec } from '../core/types';
import { occupied, pieceDef } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import { squeeze, variant, type Board } from './board';
import { probe } from './probe';
import { replay } from './solve';
import { kind } from './theme';

/** Standing still at the start must be safe for this long. */
const CALM_TICKS = 300;
const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

/** Nothing gets the player while they are still looking around. */
export function calmStart(level: Level): boolean {
  const w = createWorld(level), x = w.player.x;
  for (let t = 0; t < CALM_TICKS; t++) {
    stepWorld(w, IDLE);
    if (w.player.dead || Math.abs(w.player.x - x) > TILE) return false;
  }
  return true;
}

export interface TroubleOptions {
  difficulty: number;
  /** The winning run so far: trouble is only interesting near it. */
  inputs: readonly InputFrame[];
  path: readonly Vec[];
  /** Only pieces that get in the way of that run. */
  blocking?: boolean;
  /** How many places to look at. */
  tries?: number;
}

/** The best place found for a piece of one of these kinds, or null. Does not add it. */
export function placeTrouble(board: Board, defs: readonly PieceDef[], rng: Rng, o: TroubleOptions): { piece: Piece; blocks: boolean } | null {
  // every third moment is close enough
  const path = o.path.filter((_, i) => i % 3 === 0);
  if (!defs.length || path.length < 2) return null;
  let best: { piece: Piece; blocks: boolean; score: number } | null = null;
  for (let i = 0, seen = 0; i < (o.tries ?? 70) && seen < 6; i++) {
    const def = rng.pick(defs), piece = variant(def, rng, o.difficulty), at = rng.pick(path);
    const col = Math.floor((at.x + PLAYER_W / 2) / TILE), row = Math.floor((at.y + PLAYER_H / 2) / TILE);
    // centred on the path for free things, below or beside it for things that need a surface
    const near = def.needsSurface ? 3 : 2;
    piece.col = col - (piece.cols >> 1) + rng.int(-near, near);
    piece.row = row - (piece.rows >> 1) + rng.int(-near, near);
    if (def.needsSurface && piece.rot % 2 === 0) settle(board, piece);
    if (!squeeze(board, piece)) continue;
    const zones = occupied(piece);
    const distance = path.reduce((n, p) => zones.reduce((m, r) => Math.min(m, Math.hypot(
      Math.max(0, r.x - p.x - PLAYER_W, p.x - r.x - r.w), Math.max(0, r.y - p.y - PLAYER_H, p.y - r.y - r.h))), n), 999);
    if (o.blocking && distance > 4) continue; // too far away to block, no need to look closer
    const { hazards } = probe(piece);
    if (hazards.length && spoils(board, hazards)) continue;
    const blocks = hazards.some(h => path.some(p => overlaps({ x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H }, h)))
      || (def.role !== 'hazard' && !replay({ ...board.level, pieces: [...board.pieces, { ...piece, id: 9999 }] }, o.inputs));
    if (o.blocking && !blocks) continue;
    seen++;
    const same = board.pieces.filter(p => p.type === piece.type).length;
    const score = (blocks ? 2 : 0) - distance / 20 - same * 0.8 + (kind(def).inert ? 0 : 0.8) + rng.range(0, 2);
    if (!best || score > best.score) best = { piece, blocks, score };
  }
  return best;
}

/** Slides a piece down (or up) until it rests on something. */
export function settle(board: Board, piece: Piece): void {
  const step = piece.rot === 0 ? 1 : -1;
  for (let i = 0; i < 4; i++) {
    if (board.attached(piece)) return;
    piece.row += step;
  }
}

/** Would it leave no safe spot on something the player has to stand on? */
export function spoils(board: Board, hazards: readonly Rect[]): boolean {
  return board.pieces.some(p => {
    const def = pieceDef(p.type);
    if (def.role !== 'support') return false;
    const spans = probe(p).spans.slice(0, 3);
    return spans.length > 0 && spans.every(s => {
      let run = 0, widest = 0;
      for (let x = s.x0; x <= s.x1; x += 2) {
        const box = { x, y: s.y - PLAYER_H, w: PLAYER_W, h: PLAYER_H };
        run = hazards.some(h => overlaps(box, h)) ? 0 : run + 2;
        widest = Math.max(widest, run);
      }
      return widest < Math.min(12, s.x1 - s.x0);
    });
  });
}

/** Where the run is in the air the longest: the place where help is worth most. */
export function longestFlight(level: Level, inputs: readonly InputFrame[]): Vec | null {
  const w = createWorld(level);
  let from = 0, best = 0, at: Vec | null = null;
  const path: Vec[] = [];
  for (const input of inputs) {
    stepWorld(w, input);
    const { x, y } = playerRect(w.player);
    path.push({ x, y });
    if (w.player.grounded) from = path.length;
    else if (path.length - from > best) { best = path.length - from; at = path[(from + path.length) >> 1] ?? null; }
  }
  return at;
}

export const onScreen = (v: Vec): Vec =>
  ({ x: Math.max(0, Math.min(WIDTH - PLAYER_W, v.x)), y: Math.max(0, Math.min(HEIGHT - PLAYER_H, v.y)) });
