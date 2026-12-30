import { COLS, HEIGHT, PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import type { Rng } from '../core/rng';
import type { Level, Piece, Vec } from '../core/types';
import { makePiece, pieceDef } from '../pieces';
import { isOpen, type Way } from './block';
import type { Board } from './board';
import { care, check, interest, safety, STATES, type Run } from './generate';
import { isOver, over, overhead } from './over';
import { buildRoute } from './route';
import { replay, solve } from './solve';
import { isSky, SKY, type Theme } from './theme';
import { calmStart } from './trouble';
import { middle } from './ways';

/**
 * Closing the sky, for somebody who keeps flying over everything: something
 * hangs down from the top edge, and the way on is below it.
 */

/** Rounds it stays closed. Then there is something else to think about. */
export const SKY_STAYS = 3;
/** States for finding out whether one still gets over everything, places that get a closer look, and good ones to choose from. */
const TRY_IT = 2500, PLACES = 5, GOOD = 2;
/** Tiles that stay free below it: enough to jump through. */
const ROOM = 3;

const [ceiling, fence] = [...SKY].sort((a, b) => b.size.cols - a.size.cols);

/** Can one still get over everything? Also when that means passing close by what is deadly. */
const isHigh = (level: Level): boolean => solve({ ...level, proof: undefined }, { where: overhead(level, 2, 0), maxStates: TRY_IT }).solved;

/**
 * Hangs something into the way, so that nobody gets over everything any more,
 * and finds or builds a way below. Of those that work the most interesting
 * one. Returns the run that is left, or null when nothing worked, and then
 * nothing has changed.
 */
export function closeSky(board: Board, run: Run, rng: Rng, way: Way, theme: Theme, room: number): Run | null {
  const { level } = board, { difficulty } = level, margin = safety(difficulty), before = [...board.pieces];
  const good: { pieces: Piece[]; run: Run; score: number }[] = [];
  let looked = 0, whole = 0;
  for (const piece of places(board, rng, way)) {
    if (looked >= PLACES || whole >= GOOD) break;
    board.reset(before);
    if (!board.fits(piece)) continue;
    looked++;
    board.add(piece);
    if (!calmStart(level) || isOpen(level, way)) continue;
    const found = below(board, run, rng, theme, margin, Math.max(3, Math.min(6, room)));
    if (!found || isHigh(level)) continue;
    // where the top is full there is no room for more: then a part of the way may still be up there, if nothing better turns up
    const still = isOver(over(level, found.path));
    if (!still) whole++;
    good.push({ pieces: [...board.pieces], run: found, score: interest(level, found.path) - board.pieces.length * 0.3 - (still ? 20 : 0) });
  }
  const best = good.sort((a, b) => b.score - a.score)[0];
  board.reset(best?.pieces ?? before);
  return best?.run ?? null;
}

/** A way that is there already, or a new one. */
function below(board: Board, run: Run, rng: Rng, theme: Theme, margin: number, maxPieces: number): Run | null {
  const { level } = board, { difficulty } = level;
  const known = check(board, run, replay({ ...level, pieces: level.pieces.filter(p => !isSky(p)) }, run.inputs, margin) ? margin : 0);
  if (known) return known;
  const found = solve({ ...level, proof: undefined }, { ...care(difficulty), maxStates: STATES });
  if (found.solved) return found;
  const route = buildRoute(board, theme, rng, { difficulty, detours: 0, margin, maxPieces });
  const path = route && calmStart(level) ? replay(level, route.inputs, margin) : null;
  return path && { inputs: route!.inputs, path };
}

/** Where something could hang in this way, the most promising first. */
function places(board: Board, rng: Rng, way: Way): Piece[] {
  const path = middle(way.path), out: { piece: Piece; score: number }[] = [];
  const columnOf = (v: Vec) => Math.floor((v.x + PLAYER_W / 2) / TILE);
  const solids = board.solids();
  /** The first thing below this height, in px. */
  const next = (col: number, cols: number, y: number): number =>
    Math.min(HEIGHT, ...solids.filter(c => c.x < (col + cols) * TILE && c.x + c.w > col * TILE && c.y + c.h > y).map(c => Math.max(y, c.y)));
  for (let col = 1; col < COLS - 1; col++) {
    const here = path.filter(v => Math.abs(columnOf(v) - col) <= 0);
    if (!here.length) continue;
    const feet = Math.max(...here.map(v => v.y + PLAYER_H)), cols = rng.chance(0.75) ? 1 : 2;
    // far enough down that the way does not just dip below it
    const cut = Math.max(fence!.minSize!.rows, Math.ceil(feet / TILE) + 1), most = Math.min(fence!.maxSize!.rows, Math.floor(next(col, cols, feet) / TILE) - ROOM);
    if (cut > most) continue;
    const rows = rng.int(cut, Math.min(most, cut + 3));
    out.push({ piece: { ...makePiece(fence!.type, 0, col, 0), cols, rows }, score: rng.range(0, 3) + Math.min(3, rows / 3) });
  }
  // out of the picture: a lid over that part, now and then
  const high = path.filter(v => v.y < TILE).map(columnOf);
  if (high.length) {
    const from = Math.min(...high), to = Math.max(...high), { minSize, maxSize } = ceiling!;
    for (let i = 0; i < 8; i++) {
      // over all of it, or where there is still room
      const all = i % 2 === 0, cols = Math.max(minSize!.cols, Math.min(maxSize!.cols, all ? to - from + 1 + rng.int(0, 3) : rng.int(3, 6)));
      const col = Math.max(0, Math.min(COLS - cols, all ? from - rng.int(0, 2) : rng.pick(high) - (cols >> 1)));
      out.push({ piece: { ...makePiece(ceiling!.type, 0, col, 0), cols, rows: rng.int(1, 2) }, score: rng.range(1.5, 5) });
    }
  }
  return out.sort((a, b) => b.score - a.score).map(o => o.piece);
}

/** Opens the sky again, once it has been closed for long enough. What hung from it goes too. True when something changed. */
export function openSky(board: Board): boolean {
  const old = board.pieces.filter(p => isSky(p) && p.origin !== 'edited' && (p.rounds ?? 0) + 1 >= SKY_STAYS);
  for (const p of old) board.remove(p);
  if (old.length) for (const p of board.pieces.filter(p => p.origin !== 'edited' && pieceDef(p.type).needsSurface && !board.attached(p))) board.remove(p);
  return old.length > 0;
}
