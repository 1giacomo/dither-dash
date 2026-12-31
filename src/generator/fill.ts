import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../core/constants';
import { overlaps, standIn } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { InputFrame, Piece, Rect, Tile, Vec } from '../core/types';
import { baseAt } from '../maps';
import { occupied, pieceDef } from '../pieces';
import { createWorld, stepWorld } from '../sim/world';
import { variant, type Board } from './board';
import { guide } from './guide';
import { canHop, comfortable } from './hop';
import { probe, type Span } from './probe';
import { replay, solve } from './solve';
import type { Theme } from './theme';
import { calmStart, placeTrouble } from './trouble';
import { climbs } from './walls';

/** The level is looked at in squares of so many tiles. One with so much free air and nothing in it is empty. */
const SQUARE = 6, AIR = 22;
/** Tries for each square, and how often all of them are gone through: what was placed can be the way to the next one. */
const TRIES = 9, ROUNDS = 3;
/** A new way may not be this much shorter than the one the level is about. */
const SHORTER = 0.8;

export interface FillOptions {
  difficulty: number;
  /** px the run stays away from hazards. */
  margin: number;
  /** Pieces the level should have in the end. */
  most: number;
  /** States for looking for a way that is too short. */
  maxStates: number;
}

/**
 * A level has more room than one way through it takes. What is still empty gets
 * something as well: other ways to go, and then something to look out for on
 * them. The run stays possible, and no new way is much shorter. Returns what
 * was added: things to stand on, and the rest.
 */
export function fill(board: Board, theme: Theme, rng: Rng, run: { inputs: InputFrame[] }, o: FillOptions): { steps: Piece[]; rest: Piece[] } {
  const { level } = board, steps: Piece[] = [], rest: Piece[] = [], left = () => o.most - board.pieces.length;
  const fine = (): boolean => !!replay(level, run.inputs, o.margin);
  const defs = [...theme.plain, ...theme.plain, ...theme.special], slack = 5 - 3 * o.difficulty;
  // about two thirds of it is something to stand on
  let wanted = Math.round(left() * 0.62);
  if (wanted <= 0 || !defs.length) return { steps, rest };
  const grounds: Span[] = [...board.baseSpans, ...board.pieces.filter(p => pieceDef(p.type).role === 'support').flatMap(p => probe(p).spans.slice(0, 6))];

  const aside = sideways(board);
  for (let round = 0; round < ROUNDS && wanted > 0; round++) {
    const squares = empty(board).map(s => ({ s, at: aside(s) + rng.range(0, 8) })).filter(({ at }) => at < 30).sort((a, b) => a.at - b.at);
    let placed = 0;
    for (const { s } of squares) {
      if (wanted <= 0) break;
      for (let i = 0; i < TRIES; i++) {
        const def = rng.pick(defs), piece = variant(def, rng, o.difficulty);
        piece.col = s.col + rng.int(-1, SQUARE - 2) ; piece.row = s.row + rng.int(0, SQUARE - 1);
        if (def.needsSurface || !board.fits(piece)) continue;
        const spans = probe(piece).spans.slice(0, 4), solids = board.solids();
        const into = spans.find(b => grounds.some(a => a.y - b.y < 4 * TILE && comfortable(a, b, o.difficulty) && canHop(a, b, solids, slack)));
        if (!into) continue;
        board.add(piece);
        if (!fine()) { board.remove(piece); continue; }
        steps.push(piece); grounds.push(...spans); wanted--; placed++;
        break;
      }
    }
    if (!placed) break;
  }
  for (const p of tooShort(board, run, steps, o)) { board.remove(p); steps.splice(steps.indexOf(p), 1); }
  // without them the run may go another way than it was tried with
  if (!fine()) for (const p of steps.splice(0)) board.remove(p);

  // and something in the way there
  const loose = theme.hazards.filter(d => d.danger <= 0.25 + 0.75 * o.difficulty), extra = [...loose, ...(theme.gadgets.length ? [rng.pick(theme.gadgets)] : [])];
  for (const step of rng.shuffle(steps)) {
    if (left() <= 0 || !extra.length) break;
    if (!rng.chance(0.4 + 0.5 * o.difficulty)) continue;
    const found = placeTrouble(board, extra, rng, { difficulty: o.difficulty, inputs: run.inputs, path: over(step), tries: 24 });
    if (!found) continue;
    board.add(found.piece);
    if (fine()) rest.push(found.piece); else board.remove(found.piece);
  }
  if (!calmStart(level)) {
    for (const p of [...steps, ...rest]) board.remove(p);
    return { steps: [], rest: [] };
  }
  return { steps, rest };
}

/** Squares with a lot of air and nothing in it, by their top left tile. */
export function empty(board: Board): Tile[] {
  const taken: Rect[] = board.pieces.flatMap(p => occupied(p)), out: Tile[] = [];
  for (let row = 1; row + SQUARE <= ROWS; row += SQUARE - 1) for (let col = 0; col + SQUARE <= COLS; col += SQUARE) {
    let air = 0;
    for (let r = row; r < row + SQUARE; r++) for (let c = col; c < col + SQUARE; c++) if (baseAt(board.map, c, r) === '.') air++;
    const box = { x: col * TILE, y: row * TILE, w: SQUARE * TILE, h: SQUARE * TILE };
    if (air >= AIR && !taken.some(r => overlaps(r, box))) out.push({ col, row });
  }
  return out;
}

/** How many tiles it is out of the way to go through the middle of a square. */
function sideways(board: Board): (s: Tile) => number {
  const { start, goal } = board.level, to = (t: Tile) => guide({ goal: t, fixed: board.base, footing: [], needsFooting: false }).from;
  const fromStart = to(start), toGoal = to(goal), { x, y } = standIn(start), direct = toGoal(x, y);
  return ({ col, row }) => {
    const mx = (col + SQUARE / 2) * TILE, my = (row + SQUARE / 2) * TILE;
    return (fromStart(mx, my) + toGoal(mx, my) - direct) / 6.4;
  };
}

/** Which of the new steps make a way that is much shorter than the one there was. */
function tooShort(board: Board, run: { inputs: InputFrame[] }, steps: readonly Piece[], o: FillOptions): Piece[] {
  const { level } = board, out: Piece[] = [];
  for (let i = 0; i < 3 && steps.length > out.length; i++) {
    const now = { ...level, proof: undefined, pieces: level.pieces.filter(p => !out.includes(p)) };
    const found = solve(now, { margin: o.margin, walls: climbs(o.difficulty), powers: false, maxStates: o.maxStates });
    if (!found.solved || found.inputs.length >= run.inputs.length * SHORTER) break;
    const w = createWorld(now), on = new Set<number>();
    for (const input of found.inputs) { stepWorld(w, input); if (w.player.grounded) on.add(w.player.groundPiece); }
    const used = steps.filter(p => on.has(p.id) && !out.includes(p));
    if (!used.length) break;
    out.push(...used);
  }
  return out;
}

/** Where somebody stands and goes who is on this piece: what trouble likes to be close to. */
function over(piece: Piece): Vec[] {
  return probe(piece).spans.slice(0, 3).flatMap(({ x0, x1, y }) => {
    const points: Vec[] = [];
    for (let x = x0 - 2 * TILE; x <= x1 + 2 * TILE; x += 4) points.push({ x: Math.max(0, x), y: y - PLAYER_H - (x < x0 || x > x1 + PLAYER_W ? TILE : 0) });
    return points;
  });
}
