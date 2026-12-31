import type { Rng } from '../core/rng';
import type { InputFrame, Level, Piece, PieceDef, Vec } from '../core/types';
import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps } from '../core/geometry';
import { pieceDef } from '../pieces';
import { squeeze, variant, type Board } from './board';
import { probe } from './probe';
import { replay, solve } from './solve';
import { unpack } from './tape';
import { kind } from './theme';
import { calmStart, settle, spoils } from './trouble';
import { along, apart, boxAt, NEXT_TO } from './ways';

/** Closing a way through a level while another one stays open. */

/** A way that somebody took: where, what they stood on, and the keys they pressed (see `tape.ts`). */
export interface Way { path: readonly Vec[]; used?: readonly number[]; keys?: readonly number[] }
interface Run { inputs: InputFrame[]; path: Vec[] }

export interface CloseOptions {
  difficulty: number;
  /** px the way that stays open keeps away from hazards. */
  margin: number;
  /** What may be put in the way. */
  plugs: readonly PieceDef[];
}

/** States for finding out whether somebody still gets through somewhere. */
const TRY_IT = 1300;

/** Can this way still be taken, give or take a little? */
export const isOpen = (level: Level, way: Way): boolean =>
  solve(level, { where: along(way.path, NEXT_TO), maxStates: TRY_IT, hint: unpack(way.keys ?? []) }).solved;

/**
 * One change that gets in the way of `way` and leaves `keep` as it is: takes
 * something away that only the one needs, or puts something there. Returns the
 * run that is left, or null when nothing fits.
 */
export function plug(board: Board, rng: Rng, way: Way, keep: Run, o: CloseOptions): Run | null {
  const { level } = board, own = apart(way.path.filter((_, i) => i % 3 === 0), keep.path, 1.5 * TILE);
  if (own.length < 3) return null; // they are the same nearly everywhere
  const still = (): Run | null => {
    if (board.loose() || !calmStart(level)) return null;
    const path = replay(level, keep.inputs, o.margin);
    return path && { ...keep, path };
  };

  // something to stand on that only the other way needs
  for (const id of rng.chance(0.6) ? rng.shuffle(way.used ?? []) : []) {
    const piece = board.pieces.find(p => p.id === id && p.origin !== 'edited' && !pieceDef(p.type).home);
    if (!piece) continue;
    const at = board.pieces.indexOf(piece);
    board.pieces.splice(at, 1);
    const left = still();
    if (left) return left;
    board.pieces.splice(at, 0, piece);
  }

  const options: { piece: Piece; score: number }[] = [];
  for (let i = 0; i < 90 && options.length < 10 && o.plugs.length; i++) {
    const def = rng.pick(o.plugs), piece = variant(def, rng, Math.max(0.4, o.difficulty)), at = rng.pick(own);
    const near = def.needsSurface ? 2 : 1;
    piece.col = Math.floor((at.x + PLAYER_W / 2) / TILE) - (piece.cols >> 1) + rng.int(-near, near);
    piece.row = Math.floor((at.y + PLAYER_H / 2) / TILE) - (piece.rows >> 1) + rng.int(-near, near);
    if (def.needsSurface && piece.rot % 2 === 0) settle(board, piece);
    if (!squeeze(board, piece)) continue;
    const { hazards, rest, inert } = probe(piece), stops = hazards.length ? hazards : rest.filter(c => c.kind === 'solid');
    const covered = own.filter(p => stops.some(c => overlaps(boxAt(p), c))).length;
    if (!covered || (hazards.length && spoils(board, hazards))) continue;
    const same = board.pieces.filter(p => p.type === piece.type).length;
    // what is always there closes a way better than what comes and goes
    options.push({ piece, score: Math.min(covered, 12) + (inert || !def.step ? 5 : 0) - same * 1.5 + rng.range(0, 4) });
  }
  options.sort((a, b) => b.score - a.score);
  for (const { piece } of options.slice(0, 5)) {
    board.add(piece);
    const left = still();
    if (left) return left;
    board.remove(piece);
  }
  return null;
}

/** Good at being in the way: tall and solid. */
export const isBarrier = (d: PieceDef): boolean => d.role === 'support' && kind(d).inert && kind(d).tall;
