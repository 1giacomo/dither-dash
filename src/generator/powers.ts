import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps, pieceRect } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { InputFrame, Level, Piece, Vec } from '../core/types';
import { makePiece, pieceDef } from '../pieces';
import { AIR_JUMP, BLINK, DASH, FREEZE, GLIDER, JETPACK, POWERS, powerKind, SAVE, SHIELD, SLOW, STAR } from '../pieces/powers/kinds';
import type { Board } from './board';
import { probe } from './probe';
import { proceed, replay } from './solve';

/**
 * Power-ups in generated levels are always a bonus. Three things are proven
 * before one is placed:
 *   1. the level can be beaten without it (every proof in this folder leaves them out),
 *   2. the same runs still win with it lying there,
 *   3. somebody can pick it up and still win.
 */

/** States that getting to it, and getting to the goal with it, may cost. */
const FETCH_STATES = 350, ONWARD_STATES = 900;
/** Places to prove before giving up. */
const PROOFS = 3;

/** How often a new level comes with one, and with two. */
const chances = (difficulty: number): [number, number] => [0.4, difficulty > 0.5 ? 0.12 : 0];

export const isPower = (p: Piece): boolean => pieceDef(p.type).role === 'power';

/** What the power-ups are for: getting further, or surviving. */
const TRAVEL = [JETPACK, GLIDER, AIR_JUMP, DASH, BLINK], RESCUE = [STAR, SHIELD, FREEZE, SLOW, SAVE];

/** A new level gets a power-up now and then. `runs`: ways to win without one. */
export function addPowers(board: Board, rng: Rng, runs: readonly (readonly InputFrame[])[], margin: number, walls: boolean): void {
  const [one, two] = chances(board.level.difficulty), roll = rng.next();
  const count = roll < two ? 2 : roll < one ? 1 : 0;
  for (let i = 0; i < count; i++) offerPower(board, rng, runs, { margin, walls });
}

export interface Offer {
  margin: number;
  walls: boolean;
  /** Only what helps to survive, close to these places. Newest last. */
  deaths?: readonly Vec[];
}

/** Finds a place for one and adds it. Null when there is none that can be proven. */
export function offerPower(board: Board, rng: Rng, runs: readonly (readonly InputFrame[])[], o: Offer): Piece | null {
  const { level } = board, path = runs[0] && replay({ ...level, pieces: level.pieces.filter(p => !isPower(p)) }, runs[0]);
  if (!path) return null;
  const has = new Set(level.pieces.map(p => p.type));
  const hazards = level.pieces.filter(p => !isPower(p)).flatMap(p => probe(p).hazards);
  const moves = level.pieces.some(p => !isPower(p) && !!pieceDef(p.type).step);
  const makesSense = (id: number): boolean =>
    id === STAR || id === SHIELD ? hazards.length > 0 : id === FREEZE || id === SLOW ? moves && hazards.length > 0 : true;
  const kinds = rng.shuffle(o.deaths ? RESCUE : [...TRAVEL, ...RESCUE]).filter(id => makesSense(id) && !has.has(`power.${powerKind(id)!.key}`));

  let proofs = 0;
  for (const id of kinds) {
    const spot = bestSpot(board, rng, id, path, hazards, o.deaths);
    if (!spot) continue;
    if (proofs++ >= PROOFS) return null;
    const piece = board.add({ ...makePiece(`power.${powerKind(id)!.key}`, 0, spot.col, spot.row), origin: o.deaths ? 'helper' : 'generated' });
    if (runs.every(r => replay(level, r)) && canUseIt(level, piece, o)) return piece;
    board.remove(piece);
  }
  return null;
}

/** Is there a run that picks this one up and still wins, in the real level? */
export const canUseIt = (level: Level, piece: Piece, o: Pick<Offer, 'margin' | 'walls'>): boolean => !!usingIt(level, piece, o);

/** The keys of such a run, or null. `patience`: how many times the usual states it may cost. */
export function usingIt(level: Level, piece: Piece, { margin, walls }: Pick<Offer, 'margin' | 'walls'>, patience = 1): InputFrame[] | null {
  const id = POWERS.find(k => `power.${k.key}` === piece.type)!.id;
  const got = proceed(level, [], { tile: { col: piece.col, row: piece.row }, inAir: true, there: p => p.power === id }, { maxStates: FETCH_STATES * patience, margin, walls });
  if (!got.solved) return null;
  const on = proceed(level, got.inputs, null, { maxStates: ONWARD_STATES * patience, margin, walls });
  return on.solved && replay(level, on.inputs) ? on.inputs : null;
}

/** A good place for this kind. */
function bestSpot(board: Board, rng: Rng, id: number, path: readonly Vec[], hazards: readonly { x: number; y: number; w: number; h: number }[], deaths?: readonly Vec[]): { col: number; row: number } | undefined {
  const travels = TRAVEL.includes(id), solids = board.solids(), out: { col: number; row: number; score: number }[] = [];
  const usual = makePiece(`power.${powerKind(id)!.key}`, 0, 0, 0);
  for (let i = 0; i < 40; i++) {
    // things to get around with are worth most early on, a save point in the middle
    const [from, to] = travels ? [0.1, 0.5] : id === SAVE ? [0.3, 0.75] : [0.1, 0.75];
    const t = Math.floor(rng.range(from, to) * (path.length - 1)), at = path[t]!;
    const col = Math.floor((at.x + PLAYER_W / 2) / TILE) + rng.int(-2, 2), row = Math.floor((at.y + PLAYER_H / 2) / TILE) + rng.int(-2, 1);
    if (out.some(s => s.col === col && s.row === row) || !board.fits({ ...usual, col, row })) continue;
    const box = pieceRect({ ...usual, col, row });
    // whoever reaches for it must not reach into something deadly
    if (hazards.some(h => overlaps(h, { x: box.x - 4, y: box.y - 4, w: 24, h: 24 }))) continue;
    const ground = solids.some(c => c.kind !== 'hazard' && Math.abs(c.y - box.y - TILE) < 1 && c.x <= box.x + 3 && c.x + c.w >= box.x + 13);
    if (id === SAVE && !ground) continue;
    // A jetpack takes off with the next jump, so a run that so much as brushes past it seldom still wins
    const area = id === JETPACK ? { x: box.x - 2, y: box.y - 2, w: box.w + 4, h: box.h + 4 } : box;
    const onTheWay = path.some(v => overlaps(area, { x: v.x, y: v.y, w: PLAYER_W, h: PLAYER_H }));
    // a small detour makes it a choice. What only lasts a moment has to lie on the way, right before the danger
    let score = (onTheWay ? (id === STAR ? 1.5 : id === JETPACK ? -3 : -1) : 0) + rng.range(0, 2);
    if (id === STAR || id === SHIELD || id === FREEZE) {
      const soon = path.slice(t, t + 70);
      if (soon.some(v => hazards.some(h => overlaps(h, { x: v.x - 20, y: v.y - 20, w: PLAYER_W + 40, h: PLAYER_H + 40 })))) score += 2;
    }
    if (deaths?.length) {
      const last = deaths[deaths.length - 1]!;
      score -= Math.abs(last.x - box.x) / 60;
    }
    out.push({ col, row, score });
  }
  return out.sort((a, b) => b.score - a.score)[0];
}

