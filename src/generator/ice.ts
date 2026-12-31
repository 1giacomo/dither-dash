import { HEIGHT, PLAYER_H, PLAYER_W, STEP, TILE } from '../core/constants';
import { overlaps, pieceRect } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { Collider, InputFrame, Level, Piece, Vec } from '../core/types';
import { TUNING as MOVE } from '../motion/tuning';
import { makePiece, pieceDef } from '../pieces';
import { isFrozen } from '../pieces/powers/act';
import { FREEZE, powerKind } from '../pieces/powers/kinds';
import { createWorld, stepWorld } from '../sim/world';
import { variant, type Board } from './board';
import { canHop, comfortable, gapBetween } from './hop';
import { isPower, type Offer } from './powers';
import type { Run } from './generate';
import { probe, spansOf, type Moment, type Span } from './probe';
import { proceed, replay, withoutPowers } from './solve';
import { LOOSE } from './theme';
import { calmStart, spoils } from './trouble';

/**
 * Shortcuts of ice. Between two places on the way lies something deadly, and near the first one a
 * freeze. Whoever stops everything at the right moment stands on a saw or runs along a laser, and
 * leaves out a good part of the level. Like every power-up it is a bonus: the level is beaten without it.
 */

/** Ticks that the shortcut has to save, and what the jumps onto the ice and off it cost at least. */
const SAVES = 30, JUMPS = 15;
/** How far apart the two places may be. Two jumps get as far as `NEAR`, beyond that it takes a laser to run along. */
const NEAR = 11 * TILE, FAR = 22 * TILE, HIGH = 5 * TILE, DEEP = 7 * TILE;
/** Places to try for something new, moments to try to stand on, ways around it to look for, finished ideas to prove, and places for the freeze in each. */
const TRIES = 400, HOPS = 400, DETOURS = 12, PROOFS = 6, SPOTS = 2;
/** How much longer something new may make the usual way. */
const LONGER = 1.4;
/** Running, in px per tick. */
const SPEED = MOVE.run * STEP;
/** States for getting onto the ice, from there to the goal, and for the same without the ice. */
const ONTO = 3600, ONWARD = 1300, WITHOUT = 1700;
/** Ticks before leaving the first place in which it is good to come by the freeze. */
const SOON = 12, EARLY = 100;

/** A place where a run stood, and the first and the last tick of that. `ready`: since then it was only waiting to leave. */
interface Stop { span: Span; from: number; ready: number; to: number }

/** Everywhere a run stands that never changes. */
function stopsOf(board: Board, inputs: readonly InputFrame[]): Stop[] {
  const spans = [...board.baseSpans, ...board.pieces.flatMap(p => { const x = probe(p); return x.inert ? x.spans : []; })];
  const w = createWorld(withoutPowers(board.level)), out: Stop[] = [], path: number[] = [];
  inputs.forEach((input, t) => {
    stepWorld(w, input);
    const { grounded, x, y } = w.player;
    path.push(x);
    if (!grounded) return;
    const last = out[out.length - 1], here = (s: Span) => Math.abs(s.y - y - PLAYER_H) < 0.5 && x >= s.x0 - 1 && x <= s.x1 + 1;
    if (last && here(last.span)) { last.to = t; return; }
    const span = spans.find(s => !s.bounce && here(s));
    if (span) out.push({ span, from: t, ready: t, to: t });
  });
  for (const stop of out) for (stop.ready = stop.to; stop.ready > stop.from && Math.abs(path[stop.ready - 1]! - path[stop.to]!) < TILE;) stop.ready--;
  return out;
}

interface Pair { a: Stop; b: Stop }
/** Two places between which a straight line would be much quicker than the way. */
function pairsOf(board: Board, stops: readonly Stop[]): Pair[] {
  const solids = board.solids(), out: Pair[] = [];
  stops.forEach((a, i) => stops.slice(i + 1).forEach(b => {
    const rise = a.span.y - b.span.y, gap = gapBetween(a.span, b.span);
    if (b.from - a.ready - JUMPS - gap / SPEED < SAVES || rise > HIGH || rise < -DEEP || gap > FAR) return;
    if (comfortable(a.span, b.span, 1) && canHop(a.span, b.span, solids, 0)) return;
    out.push({ a, b });
  }));
  return out;
}

/** Where one could stand on the ice at a moment when it is the step that is missing between the two. */
function bridge(board: Board, step: Piece, { a, b }: Pair, { all, ice }: Moment): Span | null {
  const solids = board.solids(), enough = Math.max(0.5, board.level.difficulty), usual = probe(step).spans;
  const others = [...solids, ...board.pieces.flatMap(p => (p === step ? [] : probe(p).rest))].map((c): Collider => (c.kind === 'hazard' ? { ...c, kind: 'solid' } : c));
  for (const s of spansOf([...ice, ...others])) {
    if (!ice.some(c => c.y === s.y && c.x < s.x1 + PLAYER_W && c.x + c.w > s.x0)) continue;
    // a block that only now and then has spikes needs no ice
    if (usual.some(u => Math.min(u.x1, s.x1) - Math.max(u.x0, s.x0) > TILE / 2)) continue;
    if (!comfortable(a.span, s, enough) || !comfortable(s, b.span, enough)) continue;
    const on = { ...s, held: all };
    if (canHop(a.span, on, solids, 1) && canHop(on, b.span, solids, 1)) return on;
  }
  return null;
}

/** Something new and deadly between the two. Not on the board yet. */
function invent(board: Board, rng: Rng, { a, b }: Pair): Piece | null {
  const { difficulty } = board.level, used = new Set(board.pieces.map(p => p.type)), gap = gapBetween(a.span, b.span);
  const defs = LOOSE.filter(d => d.role === 'hazard' && !d.needsSurface && d.danger <= 0.35 + 0.65 * difficulty);
  // rather more of what is there already
  const known = defs.filter(d => used.has(d.type)), beam = defs.find(d => d.type === 'hazard.laser');
  const def = beam && gap > NEAR / 2 && (gap > NEAR || rng.chance(0.5)) ? beam : gap > NEAR ? null : rng.pick(known.length && rng.chance(0.5) ? known : defs);
  if (!def) return null;
  const right = b.span.x0 + b.span.x1 > a.span.x0 + a.span.x1, along = def === beam && gap > NEAR / 2;
  // a beam runs from one side to the other, and either of them may be where it comes from
  const from = right ? a.span.x1 + 10 : b.span.x1 + 10, to = right ? b.span.x0 : a.span.x0;
  const piece = variant(def, rng, difficulty, along ? { rot: rng.chance(0.5) ? 1 : 3 } : {});
  if (along) {
    const first = Math.round(from / TILE) + rng.int(0, 2), last = Math.round(to / TILE) - rng.int(1, 3);
    if (last - first < 3) return null;
    piece.params.range = last - first;
    piece.col = piece.rot === 1 ? first : last;
    piece.row = Math.floor((a.span.y + (b.span.y - a.span.y) * rng.next()) / TILE) + rng.int(-2, 1);
  } else {
    const moments = probe(piece).cold;
    if (!moments.length) return null;
    const ice = rng.pick(rng.pick(moments).ice);
    piece.col = Math.round(((from + to) / 2 - ice.x - ice.w / 2) / TILE) + rng.int(-1, 1);
    piece.row = Math.round(((a.span.y + b.span.y) / 2 - ice.y) / TILE) + rng.int(-1, 1);
  }
  return board.fits(piece) && !spoils(board, probe(piece).hazards) ? piece : null;
}

/** Good places for the freeze: a little off the way, shortly before the jump onto the ice, or in the middle of that jump. */
function spotsFor(board: Board, rng: Rng, path: readonly Vec[], leaves: number, from: Span, on: Span): Piece[] {
  const type = `power.${powerKind(FREEZE)!.key}`, hazards = board.pieces.flatMap(p => probe(p).hazards), seen = new Set<string>();
  const out: { piece: Piece; score: number }[] = [], right = on.x0 + on.x1 > from.x0 + from.x1;
  const edge = Math.max(from.x0, Math.min(from.x1, right ? on.x0 : on.x1)), first = Math.max(on.x0, Math.min(on.x1, edge));
  for (let i = 0; i < 60; i++) {
    const flying = i % 2 === 1, t = Math.max(0, leaves - rng.int(SOON, EARLY));
    const at = flying ? { x: edge + (first - edge) * rng.next(), y: Math.min(from.y, on.y) - PLAYER_H } : path[t]!;
    const col = Math.floor((at.x + 5) / TILE) + rng.int(flying ? -1 : -2, flying ? 1 : 2), row = Math.floor((at.y + 7) / TILE) + rng.int(-2, 0);
    const piece = makePiece(type, 0, col, row), key = `${col},${row}`, r = pieceRect(piece);
    if (seen.has(key) || !board.fits(piece)) continue;
    seen.add(key);
    if (hazards.some(h => overlaps(h, { x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 }))) continue;
    const onTheWay = path.some(v => overlaps(r, { x: v.x, y: v.y, w: 10, h: PLAYER_H }));
    out.push({ piece, score: (onTheWay ? 1.5 : 0) + (flying ? 0 : (leaves - t) / 60) + rng.range(0, 1) });
  }
  return out.sort((a, b) => a.score - b.score).map(o => o.piece);
}

/** Pieces that a run stands on although they kill, because everything is frozen. */
export function stepsOfIce(level: Level, inputs: readonly InputFrame[]): Set<number> {
  const w = createWorld(level), out = new Set<number>();
  for (const input of inputs) {
    stepWorld(w, input);
    const { grounded, groundPiece, groundPart } = w.player;
    if (!grounded || !isFrozen(w.player) || out.has(groundPiece)) continue;
    const rt = w.pieces.find(p => p.piece.id === groundPiece);
    if (rt?.def.colliders(rt).some(c => c.part === groundPart && c.kind === 'hazard')) out.add(groundPiece);
  }
  return out;
}

/** A run that takes the freeze, gets onto the ice and wins sooner than the usual one, which also wins without it. Null when there is none. */
function shortcut(level: Level, step: Piece, on: Span, usual: number, { margin, walls }: Offer): InputFrame[] | null {
  const parts = new Set(probe(step).cold.flatMap(m => m.ice.map(c => c.part)));
  const tile = { col: Math.floor((on.x0 + on.x1) / 2 / TILE + 0.3), row: Math.max(0, Math.min(HEIGHT / TILE - 1, Math.round(on.y / TILE) - 1)) };
  // recordings number the parts of all pieces, in thousands
  const there = (p: { power: number; groundPart: number }, id: number) => p.power === FREEZE && id === step.id && parts.has(p.groundPart % 1000);
  const onto = proceed(level, [], { tile, there }, { maxStates: ONTO, margin, walls });
  if (!onto.solved || onto.inputs.length > usual) return null;
  const all = proceed(level, onto.inputs, null, { maxStates: ONWARD, margin, walls });
  if (!all.solved || all.inputs.length > usual - SAVES || !replay(level, all.inputs) || !stepsOfIce(level, all.inputs).has(step.id)) return null;
  // is it really the step that was missing?
  const without = proceed({ ...level, pieces: level.pieces.filter(p => p !== step) }, [], null, { maxStates: WITHOUT, margin, walls });
  return without.solved && without.inputs.length < all.inputs.length + SAVES / 2 ? null : all.inputs;
}

export interface Shortcut { power: Piece; step: Piece; /** The usual way, with whatever is new on it. */ run: Run; /** The one over the ice. */ inputs: InputFrame[] }
export interface IceOffer extends Offer {
  /** Something new is on the board: the usual way, or one around it that is not much harder to find. */
  around: (run: Run, added: Piece) => Run | null;
  /** Everything is in place: the runs that win without a power-up, or null when the level is not what it should be any more. */
  fine: (run: Run) => InputFrame[][] | null;
}

/**
 * Adds a freeze, and something to freeze if there is nothing that will do. That may lie on the usual
 * way, as long as there is one around it. Returns null when nothing has changed.
 */
export function offerIce(board: Board, rng: Rng, inputs: InputFrame[], o: IceOffer): Shortcut | null {
  const { level } = board, path = replay(withoutPowers(level), inputs);
  if (!path || level.pieces.some(isPower)) return null;
  const usual: Run = { inputs, path }, pairs = rng.shuffle(pairsOf(board, stopsOf(board, inputs)));
  if (!pairs.length) return null;
  let hops = HOPS, proofs = PROOFS, detours = DETOURS;
  const attempt = (pair: Pair, step: Piece, added: boolean): Shortcut | null => {
    let on: Span | null = null;
    for (const moment of rng.shuffle(probe(step).cold).slice(0, 6)) if (hops-- > 0 && (on = bridge(board, step, pair, moment))) break;
    if (!on) return null;
    let run: Run | null = usual, leaves: number | undefined = pair.a.to;
    if (added) {
      board.add(step);
      if (!replay(level, inputs, o.margin)) {
        run = detours-- > 0 ? o.around(usual, step) : null;
        leaves = run ? stopsOf(board, run.inputs).find(s => s.span.y === pair.a.span.y && s.span.x0 === pair.a.span.x0)?.to : undefined;
      }
      if (run && (run.inputs.length > LONGER * inputs.length || !calmStart(level))) run = null;
    }
    let tried = 0;
    if (run && leaves !== undefined) for (const power of spotsFor(board, rng, run.path, leaves, pair.a.span, on)) {
      if (tried >= SPOTS || proofs <= 0) break;
      board.add(power);
      // whoever goes the usual way must not run into it: then everything after that would come at another time
      const quick = replay(level, run.inputs) && (tried++, proofs--, shortcut(level, step, on, run.inputs.length, o));
      const runs = quick && o.fine(run);
      if (runs?.every(r => r.length >= quick!.length + SAVES && replay(level, r))) return { power, step, run, inputs: quick! };
      // that was a long look for nothing
      if (quick) proofs -= 2;
      board.remove(power);
    }
    if (added) board.remove(step);
    return null;
  };
  // first what is there already
  const there = board.pieces.filter(p => pieceDef(p.type).role === 'hazard' && probe(p).cold.length);
  for (const pair of pairs) for (const step of there) {
    const found = attempt(pair, step, false);
    if (found) return found;
  }
  for (let i = 0; i < TRIES && hops > 0 && proofs > 0; i++) {
    const pair = pairs[i % pairs.length]!, step = invent(board, rng, pair), found = step && attempt(pair, step, true);
    if (found) return found;
  }
  return null;
}
