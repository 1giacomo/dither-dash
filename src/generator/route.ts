import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../core/constants';
import { goalRect, overlaps, pieceRect, standIn } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { InputFrame, Piece, PieceDef, Tile } from '../core/types';
import { baseAt } from '../maps';
import { pieceDef } from '../pieces';
import { squeeze, variant, type Board } from './board';
import { guide } from './guide';
import { canHop, climb, comfortable } from './hop';
import { probe, type Span } from './probe';
import { proceed } from './solve';
import { invent, landOn, type Stunt } from './stunt';
import { kind, type Theme } from './theme';
import { climbable, climbs, facesOf, tower } from './walls';

type Field = (x: number, y: number) => number;
/** Where the route has got to: one place, or a few when it moves. */
interface Stop {
  spans: Span[];
  /** What was added for it. The player ends up on the first one. */
  pieces: Piece[];
  on?: Piece;
  /** What gets the player here from the start, and where on it they arrive. */
  inputs: InputFrame[];
  x: number;
  /** Got there over a wall. */
  climb?: boolean;
  stunt?: Stunt;
}
interface Option { spans: Span[]; /** Stands on this one, which was there before. */ on?: Piece; pieces: Piece[]; at: Span; score: number; climb?: boolean; stunt?: Stunt }

export interface RouteOptions {
  difficulty: number;
  /** Places the route should pass on its way, to make it less straight. */
  detours: number;
  maxPieces: number;
  /** px to stay away from hazards. */
  margin: number;
  /** Stretches that take several tools working together. Without at least one of them the route counts as failed. */
  stunts?: number;
  /** Tries at making them up, for each. Most come to nothing. */
  ideas?: number;
  /** Tries that are left for the whole level, over all its drafts. */
  budget?: { ideas: number };
  /** Stay in here. Left out: anywhere. */
  where?: (x: number, y: number) => boolean;
}
/** `teams`: the tools of each stunt on the way. None of them can be done without. */
export interface Route { inputs: InputFrame[]; teams: Piece[][] }

/** Tries at making up one stunt, all in all and from one place. */
const IDEAS = 10, AT_ONCE = 5;
/** Ticks per tile in the guide's estimate. */
const PER_TILE = 6.4;
/** States one jump may cost, one onto or off a landmark, which may have to wait for its ride, and the last stretch to the goal. */
const HOP_STATES = 350, CLIMB_STATES = 800, RIDE_STATES = 1200, LAST_STATES = 1200;

/**
 * Adds things to stand on until there is a way from start to goal. Every step
 * is played with the real physics before the next one is planned, so the
 * result is a run that wins. Null when it got stuck.
 */
export function buildRoute(board: Board, theme: Theme, rng: Rng, o: RouteOptions): Route | null {
  const { level } = board, { difficulty, margin } = o, walls = climbs(difficulty);
  const first = board.spanAt(level.start);
  if (!first) return null;
  const slack = 5 - 3 * difficulty;
  // a jump from higher up than this leaves the picture
  const ceiling = Math.min(4, level.start.row, level.goal.row) * TILE;
  const { where } = o, within = where ? { where } : {};
  const fieldTo = (t: Tile): Field => guide({ goal: t, fixed: board.base, footing: [], needsFooting: false, ...within }).from;
  const toGoal = fieldTo(level.goal), goal = goalRect(level.goal);
  const aims = detours(board, rng, o.detours, fieldTo).map(tile => ({ field: fieldTo(tile), near: PER_TILE * 3.5 }));
  aims.push({ field: toGoal, near: 0 });

  const value = (field: Field, s: Span) => Math.min(...[s.x0, (s.x0 + s.x1) / 2, s.x1].map(x => field(x, s.y - PLAYER_H)));
  const valueOf = (field: Field, spans: readonly Span[]) => Math.min(...spans.map(s => value(field, s)));
  const atGoal = (s: Span) => overlaps({ x: s.x0, y: s.y - PLAYER_H, w: s.x1 - s.x0 + PLAYER_W, h: PLAYER_H }, goal);
  const goalSpans = board.baseSpans.filter(atGoal);

  /** The first of these places that looks reachable. */
  const hop = (from: Stop, to: readonly Span[], ground: ReturnType<Board['solids']>): Span | undefined =>
    to.find(b => (!where || where((b.x0 + b.x1) / 2, b.y - PLAYER_H)) && from.spans.some(a => (a.bounce || comfortable(a, b, difficulty)) && canHop(a, b, ground, slack)));

  const faces = new Map(walls ? board.baseSpans.map(b => [b, facesOf(board.map, b)]) : []);
  const trail: Stop[] = [{ spans: [first], pieces: [], inputs: [], x: standIn(level.start).x }], usedBase = new Set<Span>([first]);
  // things that were there before the route: just as good as the ground
  // What only this map has is worth a ride whenever it leads somewhere, and how high it goes is the map's business.
  const steps = board.pieces.filter(p => pieceDef(p.type).role === 'support').map(piece => {
    const { home, force } = pieceDef(piece.type), { spans: all, bounce } = probe(piece), spans = spread(all).filter(s => home || s.y >= ceiling);
    return { piece, spans, home: !!home, bounce: !!home && bounce > 0, pulls: home && force ? all : null, missed: 0 };
  }).filter(s => s.spans.length);
  const isRide = (p?: Piece) => !!p && !!pieceDef(p.type).home;
  let patience = 6, aim = 0, ideas = Math.min((o.ideas ?? IDEAS) * (o.stunts ?? 0), o.budget?.ideas ?? Infinity);
  while (trail.length <= o.maxPieces + 6) {
    const from = trail[trail.length - 1]!, ground = board.solids();
    if (o.stunts && ideas <= 0 && !trail.some(s => s.stunt)) return null;
    while (aim < aims.length - 1 && valueOf(aims[aim]!.field, from.spans) < aims[aim]!.near) aim++;
    const field = aims[aim]!.field, here = Math.max(valueOf(field, from.spans), field(from.x, from.spans[0]!.y - PLAYER_H));
    if (aim === aims.length - 1 && (from.spans.some(atGoal) || hop(from, goalSpans, ground))) {
      const end = proceed(level, from.inputs, null, { maxStates: LAST_STATES, margin, walls, ...within });
      if (end.solved) return { inputs: end.inputs, teams: trail.flatMap(s => (s.stunt ? [s.stunt.tools] : [])) };
    }

    const placed = trail.reduce((n, s) => n + s.pieces.length, 0);
    const options: Option[] = [];
    // several things working together
    if (ideas > 0 && placed + 3 <= o.maxPieces && from.spans.length === 1 && trail.filter(s => s.stunt).length < (o.stunts ?? 0)) {
      const ground = board.baseSpans.filter(b => !usedBase.has(b)), at = from.spans[0]!;
      let stunt: Stunt | null = null;
      for (let i = 0; i < AT_ONCE && ideas > 0 && !stunt; i++, ideas--) {
        if (o.budget) o.budget.ideas--;
        stunt = invent({ board, theme, rng, difficulty, field, inputs: from.inputs, from: at, ground, ceiling, margin, walls, ...within });
      }
      if (stunt) options.push({ spans: stunt.spans, pieces: [...(stunt.landing ? [stunt.landing] : []), ...stunt.tools], at: stunt.spans[0]!, score: 99, stunt });
    }
    // ground that is already there
    for (const b of board.baseSpans) {
      if (usedBase.has(b)) continue;
      const gain = (here - value(field, b)) / PER_TILE;
      if (gain < 1) continue;
      const score = Math.min(gain, 8) + rng.range(0, 4);
      if (hop(from, [b], ground)) options.push({ spans: [b], pieces: [], at: b, score });
      else if (walls && from.spans.some(a => climbable(faces.get(b)!, a, difficulty))) options.push({ spans: [b], pieces: [], at: b, score, climb: true });
    }
    for (const { piece, spans, home, bounce, pulls, missed } of steps) {
      if (missed >= 2 || trail.some(s => s.on === piece)) continue; // waiting for a ride that doesn't come is expensive
      const gain = (here - valueOf(field, spans)) / PER_TILE;
      if (gain < 1 && !bounce) continue;
      // one that pulls the player up can be out of reach for a jump
      const at = pulls ? closest(pulls, from.x, where) : hop(from, spans, ground);
      if (at) options.push({ spans, on: piece, pieces: [], at, score: Math.min(gain, 8) + (home ? 2.5 : 0) + rng.range(0, 4) });
    }
    // something to climb, once or twice
    const climbed = trail.filter(s => s.climb).length;
    if (theme.tall.length && placed + 1 < o.maxPieces && climbed < (difficulty < 0.6 ? 1 : 2)) for (let i = 0, valid = 0; i < 40 && valid < 2; i++) {
      const pieces = tower(rng.pick(from.spans), theme.tall, rng, difficulty), goal = pieces[0]!;
      if (goal.row * TILE < ceiling || (pieces[1] && overlaps(pieceRect(goal), pieceRect(pieces[1]))) || !pieces.every(p => board.fits(p))) continue;
      const spans = probe(goal).spans.filter(s => s.y === goal.row * TILE), gain = (here - valueOf(field, spans)) / PER_TILE;
      if (!spans.length || gain < 0.8) continue;
      valid++;
      options.push({ spans, pieces, at: spans[0]!, score: Math.min(gain, 7) + 2 + rng.range(0, 3.5), climb: true });
    }
    // new pieces
    if (placed < o.maxPieces) for (let i = 0, valid = 0; i < 70 && valid < 4; i++) {
      const piece = propose(from, theme, rng, difficulty);
      if (!piece || !squeeze(board, piece)) continue;
      const known = probe(piece), spans = spread(known.spans).filter(s => s.y >= ceiling);
      const gain = (here - valueOf(field, spans)) / PER_TILE;
      if (!spans.length || (gain < 0.8 && !known.bounce)) continue;
      const at = hop(from, spans, ground);
      if (!at) continue;
      valid++;
      const last = trail[trail.length - 2], same = board.pieces.filter(p => p.type === piece.type).length;
      const flat = Math.abs(from.spans[0]!.y - at.y) < 4;
      const straight = last && Math.sign(last.spans[0]!.y - from.spans[0]!.y) === Math.sign(from.spans[0]!.y - at.y);
      const score = Math.min(gain, 7) - (flat ? 2 : 0) - (straight ? 1 : 0) - same * 1.3
        + (known.bounce ? 1.5 : 0) + (kind(pieceDef(piece.type)).inert ? 0 : 1) + rng.range(0, 3.5);
      options.push({ spans, pieces: [piece], at, score });
    }

    options.sort((a, b) => b.score - a.score);
    if (!options.slice(0, 3).some(take)) {
      // stuck: take back the last step or two and try something else
      if (patience-- <= 0 || trail.length < 2) return null;
      for (let i = 0; i < 2 && trail.length > 1; i++) {
        const gone = trail.pop()!;
        gone.pieces.forEach(p => board.remove(p));
        usedBase.delete(gone.spans[0]!);
      }
    }

    function take({ spans, on, pieces, at, climb, stunt }: Option): boolean {
      for (const p of pieces) board.add(p);
      if (stunt) {
        // played already
        trail.push({ spans, pieces, inputs: stunt.inputs, x: stunt.x, stunt });
        if (!stunt.landing) usedBase.add(at);
        return true;
      }
      const piece = on ?? pieces[0];
      const run = proceed(level, from.inputs, landOn(at, piece), { maxStates: isRide(on) || isRide(from.on) ? RIDE_STATES : climb ? CLIMB_STATES : HOP_STATES, margin, walls, ...within });
      if (run.solved) {
        trail.push({ spans, pieces, inputs: run.inputs, x: run.end?.x ?? at.x0, ...(climb ? { climb } : {}), ...(on ? { on } : {}) });
        if (!piece) usedBase.add(at);
        return true;
      }
      if (isRide(on)) steps.find(s => s.piece === on)!.missed++;
      for (const p of pieces) board.remove(p);
      return false;
    }
  }
  return null;
}

/** The place nearest to where the player is, if it is near at all. */
function closest(spans: readonly Span[], x: number, where?: (x: number, y: number) => boolean): Span | undefined {
  const mid = (s: Span) => (s.x0 + s.x1) / 2, best = [...spans].sort((a, b) => Math.abs(mid(a) - x) - Math.abs(mid(b) - x))[0]!;
  return Math.abs(mid(best) - x) < 6 * TILE && (!where || where(mid(best), best.y - PLAYER_H)) ? best : undefined;
}

/** A handful of moments is enough to know where a moving thing goes. */
function spread(spans: readonly Span[]): Span[] {
  if (spans.length <= 3) return [...spans];
  const sorted = [...spans].sort((a, b) => a.x0 - b.x0 || a.y - b.y), byY = [...spans].sort((a, b) => a.y - b.y);
  return [...new Set([sorted[0]!, sorted[sorted.length - 1]!, byY[0]!, byY[byY.length - 1]!])];
}

/** Some piece one jump away. It may well not fit. */
function propose(from: Stop, theme: Theme, rng: Rng, difficulty: number): Piece | null {
  const a = rng.pick(from.spans);
  const bouncy = theme.gadgets.filter(d => kind(d).bounce);
  const lists: PieceDef[][] = [theme.plain, theme.special, bouncy];
  const wants = a.bounce ? 0 : rng.next() < 0.15 ? 2 : rng.next() < 0.35 + 0.25 * difficulty ? 1 : 0;
  const list = lists[wants]!.length ? lists[wants]! : theme.plain.length ? theme.plain : theme.special;
  if (!list.length) return null;
  const def = rng.pick(list), piece = variant(def, rng, difficulty);
  const left = a.x0 + PLAYER_W - 3, right = a.x1 + 3, foot = Math.round(a.y / TILE);
  if (def.needsSurface) {
    // stands on the ground we are on
    piece.rot = 0;
    piece.col = rng.int(Math.round(left / TILE), Math.max(Math.round(left / TILE), Math.round(right / TILE) - piece.cols));
    piece.row = foot - piece.rows;
    return piece;
  }
  const rise = a.bounce ? rng.int(3, 7) : rng.pick([-3, -2, -1, -1, 0, 1, 1, 2, 2, 3, climb(difficulty)]);
  const steep = rise >= 2, widest = 2 + Math.round(3.4 * difficulty) + (rise < 0 ? 1 : 0);
  const gap = steep ? rng.int(-1, Math.min(3, widest)) : rng.int(1, widest);
  piece.row = foot - rise;
  if (rise > 0 && right - left > 6 * TILE && rng.chance(0.6)) {
    // from the middle of a wide floor
    piece.col = Math.round((from.x + rng.range(-150, 150)) / TILE) - (piece.cols >> 1);
    return piece;
  }
  piece.col = rng.chance(0.5) ? Math.round(right / TILE) + gap : Math.round(left / TILE) - gap - piece.cols;
  return piece;
}

/** Open places that are a bit out of the way, but not absurdly so. */
function detours(board: Board, rng: Rng, count: number, fieldTo: (t: Tile) => Field): Tile[] {
  if (!count) return [];
  const { start, goal } = board.level, fromStart = fieldTo(start), toGoal = fieldTo(goal);
  const px = (t: Tile) => [t.col * TILE + 3, t.row * TILE + 2] as const;
  const direct = toGoal(...px(start)), out: { tile: Tile; along: number }[] = [];
  const pieces = board.pieces.map(pieceRect);
  for (let i = 0; i < 60 && out.length < count; i++) {
    const tile = { col: rng.int(2, COLS - 3), row: rng.int(3, ROWS - 4) };
    const [x, y] = px(tile), box = { x: x - TILE, y: y - TILE, w: 3 * TILE, h: 3 * TILE };
    if (baseAt(board.map, tile.col, tile.row) !== '.' || pieces.some(p => overlaps(p, box))) continue;
    const a = fromStart(x, y), b = toGoal(x, y), extra = (a + b - direct) / PER_TILE;
    if (a > 1500 || b > 1500 || extra > 16 || extra < 1.5 || a < 4 * PER_TILE || b < 4 * PER_TILE) continue;
    if (out.some(o => Math.abs(o.tile.col - tile.col) + Math.abs(o.tile.row - tile.row) < 7)) continue;
    out.push({ tile, along: a - b });
  }
  return out.sort((a, b) => a.along - b.along).map(o => o.tile);
}
