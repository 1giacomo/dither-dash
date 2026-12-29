import { HEIGHT, PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { pieceRect } from '../core/geometry';
import { Rng } from '../core/rng';
import type { InputFrame, Level, Piece, PieceDef, Rect, Vec } from '../core/types';
import { pieceDef } from '../pieces';
import { isOpen, plug, type Way } from './block';
import { Board, sizeRange, variant } from './board';
import { beatable, care, check, dropDoors, plugsFor, safety, STATES, stillNeeded, winningRuns, type Run } from './generate';
import { isPower, offerPower } from './powers';
import { probe } from './probe';
import { buildRoute } from './route';
import { replay, solve, track } from './solve';
import { pack } from './tape';
import { isPlain, leads, LOOSE, pickTheme, type Theme } from './theme';
import { calmStart, longestFlight, placeTrouble } from './trouble';
import { climbs } from './walls';
import { along, NEXT_TO, sameWay, stretch } from './ways';

export interface EvolveOptions {
  /** Where the player died, newest last: top-left of the player, as in the "die" event. */
  deaths?: readonly Vec[];
  /** The new difficulty, from the director. Left out: one small step. */
  difficulty?: number;
  /** A way the player should not get to take again. Closed if another one can be kept or made. */
  close?: Way;
  /** Easier: which kind of help is wanted, something to stand on or less that hurts. The other kind comes when there is no such help. Left out: what fits the deaths. */
  help?: 'support' | 'less';
}

/** More pieces than this and the screen gets unreadable. */
const CROWDED = 20;

/** The same scenario, one step harder or easier. Still proven to be beatable. */
export function evolve(level: Level, direction: 'harder' | 'easier', seed: number, options: EvolveOptions = {}): Level {
  const step = direction === 'harder' ? 0.08 : -0.08;
  const difficulty = Math.max(0, Math.min(1, options.difficulty ?? level.difficulty + step));
  const next: Level = { ...structuredClone(level), difficulty };
  const board = new Board(next), rng = new Rng(seed ^ 0x5bd1e995);
  // Power-ups are a bonus: all the work is done as if there were none, then they come back
  const powers = next.pieces.filter(isPower), placed = board.away = powers.filter(p => p.origin === 'edited');
  board.reset(next.pieces.filter(p => !isPower(p)));
  let run = proof(next, difficulty);
  // Somebody built this one around a power-up. Whatever makes it work without would take away what it is about
  if (!run && powers.length && solve(level).solved) return structuredClone(level);
  // Not beatable at all, which only happens to edited levels: that comes first.
  run ??= mend(board, rng);
  if (!run) { board.reset([...board.pieces, ...powers]); return next; }
  const before = [...next.pieces], walls = climbs(difficulty) || !beatable(next, false);
  const { teams = [] } = next;
  delete next.proof;
  let end = direction === 'easier' ? easier(board, run, rng, options.deaths ?? [], options.help) : null, closed = false;
  if (!end && options.close) {
    end = reroute(board, run, rng, options.close);
    closed = !!end;
    if (closed) next.closed = (next.closed ?? 0) + 1;
  }
  end ??= harder(board, run, rng);
  const kept = teams.length ? stillNeeded(next, teams, end.inputs) : [];
  end = dropDoors(board, end, replay(next, end.inputs, safety(difficulty)) ? safety(difficulty) : 0, kept.flat());
  // the last word: a proof that starts from nothing, unless the way is a special one
  if (!kept.length && !next.closed && !beatable(next, walls)) { board.reset(before); end = run; }
  if (kept.length) next.teams = kept; else delete next.teams;
  next.proof = pack(end.inputs);
  // From here on only power-ups change. What has to win with them lying there: the runs that win without
  const runs = winningRuns(next, walls) ?? [end.inputs];
  // harder can also mean that a power-up is gone, but never one that somebody placed
  board.away = [];
  putBack(board, direction === 'easier' || rng.chance(0.6) ? powers : placed, runs, closed ? options.close : undefined);
  if (placed.length && !runs.every(r => replay(next, r)) && !solve(next).solved) return structuredClone(level);
  // stuck: now and then there is something to pick up as well
  if (direction === 'easier' && !powers.length && rng.chance(GIFTS)) give(board, rng, runs, walls, options.deaths ?? []);
  return next;
}

/** How often a player who is stuck gets a power-up. */
const GIFTS = 0.35;

function give(board: Board, rng: Rng, runs: readonly InputFrame[][], walls: boolean, deaths: readonly Vec[]): void {
  offerPower(board, rng, runs, { margin: Math.min(...runs.map(inputs => kept(board.level, { inputs }))), walls, deaths });
}

/** The power-ups from before, as long as they fit, these runs still win with them lying there, and none opens a way again that was just closed. Those that somebody placed always come back. */
function putBack(board: Board, powers: readonly Piece[], runs: readonly InputFrame[][], closed?: Way): void {
  const { level } = board;
  for (const p of powers) {
    const placed = p.origin === 'edited';
    if (!placed && !board.fits(p)) continue;
    const id = p.id;
    board.add(p);
    if (!board.pieces.some(o => o !== p && o.id === id)) p.id = id;
    if (!placed && (!runs.every(r => replay(level, r)) || (closed && isOpen(level, closed)))) board.remove(p);
  }
}

/** A winning run, careful if possible, any run if not. */
function proof(level: Level, difficulty: number): Run | null {
  const careful = solve(level, { ...care(difficulty), maxStates: STATES });
  if (careful.solved) return careful;
  const any = solve(level);
  return any.solved ? any : null;
}

/**
 * Margin this run keeps already: a level that was tight before must not count as broken.
 * Ask before changing the board: a piece in the way of the run would make it 0.
 */
const kept = (level: Level, run: Pick<Run, 'inputs'>): number =>
  [safety(level.difficulty), 1].find(m => replay(level, run.inputs, m)) ?? 0;

// ── Harder ────────────────────────────────────────────────────────────────

type Change = (board: Board, run: Run, rng: Rng) => Run | null;

function harder(board: Board, run: Run, rng: Rng): Run {
  const { difficulty } = board.level;
  const theme = pickTheme(rng, difficulty), known = (role: string) => {
    const used = new Set(board.pieces.map(p => p.type));
    return LOOSE.filter(d => d.role === role && used.has(d.type));
  };
  // one new idea now and then, otherwise more of what this level is about
  const hazards = rng.chance(0.5) || known('hazard').length < 2 ? [...theme.hazards, ...known('hazard')] : known('hazard');
  const add = (defs: readonly PieceDef[], blocking: boolean): Change => (b, r, g) => {
    if (b.pieces.length >= CROWDED) return null;
    const few = defs.filter(d => b.pieces.filter(p => p.type === d.type).length < 4);
    const found = placeTrouble(b, few, g, { difficulty, ...r, blocking });
    if (!found) return null;
    const margin = kept(b.level, r);
    b.add(found.piece);
    const after = check(b, r, margin, found.piece);
    if (!after) b.remove(found.piece);
    return after;
  };
  const changes: Change[] = [
    add(hazards, true), add(hazards, true), nastier, rng.chance(0.5) || board.level.teams ? withdrawHelp : add(theme.gadgets, false), add(hazards, false), nastier, withdrawHelp,
  ];
  let wanted = rng.chance(0.3 + 0.5 * difficulty) ? 2 : 1;
  for (const change of changes) {
    if (!wanted) break;
    for (let i = 0; i < 3; i++) {
      const after = change(board, run, rng);
      if (after) { run = after; wanted--; break; }
    }
  }
  return run;
}

/**
 * Closes a way the player took. First there has to be another one: the one the
 * engine had in mind, one that nobody has found yet, or a new one that is
 * built for it. Null when that did not work out, and nothing has changed.
 */
function reroute(board: Board, run: Run, rng: Rng, way: Way): Run | null {
  const { level } = board, { difficulty } = level, margin = safety(difficulty), before = [...board.pieces];
  if (way.path.length < 20) return null;
  const theme = pickTheme(rng, difficulty), used = new Set(board.pieces.map(p => p.type));
  const plugs = plugsFor([...theme.hazards, ...LOOSE.filter(d => d.role === 'hazard' && used.has(d.type))]);
  for (const other of ways(board, run, rng, way, theme, margin)) {
    let keep: Run | null = other;
    for (let i = 0; i < 5 && keep; i++) {
      if (!isOpen(level, way)) return clear(board, way, keep);
      if (board.pieces.length > CROWDED + 3) break;
      keep = plug(board, rng, way, keep, { difficulty, margin: replay(level, keep.inputs, margin) ? margin : 0, plugs });
    }
    if (keep && !isOpen(level, way)) return clear(board, way, keep);
    board.reset(before);
  }
  // the last try at building one may have left things behind
  board.reset(before);
  return null;
}

/** What only the closed way needed goes too: less to look at, and no false hopes. */
function clear(board: Board, way: Way, keep: Run): Run {
  const { level } = board, margin = kept(level, keep);
  for (const id of way.used ?? []) {
    const at = board.pieces.findIndex(p => p.id === id && p.origin !== 'edited' && !pieceDef(p.type).home);
    if (at < 0) continue;
    const [piece] = board.pieces.splice(at, 1), path = board.loose() || !calmStart(level) ? null : replay(level, keep.inputs, margin);
    if (path && !isOpen(level, way)) keep = { ...keep, path };
    else board.pieces.splice(at, 0, piece!);
  }
  return keep;
}

/** Other ways to the goal, one after the other. Whatever has to be built for one is on the board when it comes. */
function* ways(board: Board, run: Run, rng: Rng, way: Way, theme: Theme, margin: number): Generator<Run> {
  const { level } = board, { difficulty } = level, before = [...board.pieces];
  if (!sameWay(run.path, way.path)) yield run;
  const without = (from: number, to: number) => { const near = along(stretch(way.path, from, to), NEXT_TO); return (x: number, y: number) => !near(x, y); };
  for (const where of [without(0.2, 0.8), without(0.35, 0.65)]) {
    const found = solve(level, { ...care(difficulty), maxStates: STATES, where, hint: [] });
    if (found.solved) { yield found; break; }
  }
  // something new: sometimes a trick that takes several pieces
  for (let i = 0; i < 4; i++) {
    board.reset(before);
    const where = without(...rng.pick<[number, number]>([[0.2, 0.8], [0.3, 0.7], [0.4, 0.6]])), room = CROWDED + 2 - board.pieces.length;
    if (room < 2) board.reset(before.filter(p => p.origin === 'edited' || pieceDef(p.type).role === 'support'));
    const route = buildRoute(board, theme, rng, { difficulty, detours: 0, margin, where, stunts: i % 2, ideas: 6, maxPieces: Math.max(3, Math.min(6, room)) });
    const path = route && calmStart(level) ? replay(level, route.inputs, margin) : null;
    if (path) yield { inputs: route!.inputs, path };
  }
}

/** Takes back a helper piece. */
const withdrawHelp: Change = (board, run, rng) => {
  const helpers = board.pieces.filter(p => p.origin === 'helper');
  if (!helpers.length) return null;
  return without(board, rng.pick(helpers), run);
};

function without(board: Board, piece: Piece, run: Run): Run | null {
  const at = board.pieces.indexOf(piece), margin = kept(board.level, run);
  board.pieces.splice(at, 1);
  const after = check(board, run, margin);
  if (!after) board.pieces.splice(at, 0, piece);
  return after;
}

/** Swaps something safe for a nastier thing of the same role, in the same place. */
const nastier: Change = (board, run, rng) => {
  const { difficulty } = board.level, old = rng.pick(board.pieces.length ? board.pieces : [null]);
  if (!old || old.origin === 'edited' || board.level.teams?.some(t => t.includes(old.id))) return null;
  const was = pieceDef(old.type);
  if (was.home) return null;
  const defs = LOOSE.filter(d => {
    if (d.role !== was.role || d.type === was.type || leads(d) || d.danger <= was.danger || d.danger > was.danger + 0.5 || d.needsSurface !== was.needsSurface) return false;
    const { min, max } = sizeRange(d, old.rot);
    return (d.rotations ?? [0]).includes(old.rot) && min.cols <= old.cols && min.rows <= old.rows && max.cols >= Math.min(old.cols, 2);
  });
  if (!defs.length) return null;
  const def = rng.pick(defs), piece = variant(def, rng, difficulty, { col: old.col, row: old.row, cols: old.cols, rot: old.rot });
  piece.id = old.id;
  piece.origin = old.origin;
  if (!board.fits(piece, old)) return null;
  const at = board.pieces.indexOf(old), margin = kept(board.level, run);
  board.pieces[at] = piece;
  const after = check(board, run, margin);
  if (!after) board.pieces[at] = old;
  return after;
};

// ── Easier ────────────────────────────────────────────────────────────────

/** How far away a death still says something about a piece. */
const NEARBY = 14;

function easier(board: Board, run: Run, rng: Rng, deaths: readonly Vec[], kind?: EvolveOptions['help']): Run {
  const falls = deaths.filter(d => d.y > HEIGHT - 3 * TILE).length;
  const blame = suspects(board, run, deaths);
  const fell = falls * 2 > deaths.length;
  const remove = () => blame.slice(0, 3).some(p => {
    const after = without(board, p, run);
    if (after) run = after;
    return !!after;
  });
  const support = () => {
    const after = help(board, run, rng, deaths);
    if (after) run = after;
    return !!after;
  };
  // falling: something to land on. Killed: take away what did it.
  if (kind ? kind === 'support' : fell || (!deaths.length && !blame.length)) { if (!support()) remove(); }
  else if (!remove()) support();
  return run;
}

/** Deadly pieces, the most likely killer first. Never what the map brought along: a tide can kill, but the map is built around it. */
function suspects(board: Board, run: Run, deaths: readonly Vec[]): Piece[] {
  const score = (p: Piece): number => {
    const hazards = probe(p).hazards;
    if (!hazards.length) return 0;
    const near = (v: Vec) => Math.min(...hazards.map(h => distance(h, v)));
    const kills = deaths.reduce((n, d, i) => n + (near(d) < NEARBY ? 1 + i / deaths.length : 0), 0);
    const onTheWay = run.path.some(v => near(v) < 2 * TILE) ? 0.4 : 0;
    return kills * 2 + onTheWay + pieceDef(p.type).danger * 0.5;
  };
  return board.pieces.filter(p => !pieceDef(p.type).home).map(p => ({ p, s: score(p) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.p);
}

const distance = (r: Rect, v: Vec): number =>
  Math.hypot(Math.max(0, r.x - v.x - PLAYER_W, v.x - r.x - r.w), Math.max(0, r.y - v.y - PLAYER_H, v.y - r.y - r.h));

/** Puts a plain platform where the player keeps falling, or under the longest jump. */
function help(board: Board, run: Run, rng: Rng, deaths: readonly Vec[]): Run | null {
  const spots: Vec[] = [];
  const fallen = deaths.filter(d => d.y > HEIGHT - 3 * TILE);
  if (fallen.length) {
    // the point of the good run above the place where most of them went down
    const xs = fallen.map(d => d.x).sort((a, b) => a - b), x = xs[xs.length >> 1]!;
    const over = run.path.filter(v => Math.abs(v.x - x) < TILE);
    if (over.length) spots.push(over.reduce((a, b) => (b.y > a.y ? b : a)));
  } else if (deaths.length) spots.push(deaths[deaths.length - 1]!);
  const flight = longestFlight(board.level, run.inputs);
  if (flight) spots.push(flight);
  for (const s of spots) {
    const after = bridge(board, run, rng, s);
    if (after) return after;
  }
  return null;
}

/** A helper platform a little below this point, as close as it fits. */
function bridge(board: Board, run: Run | null, rng: Rng, at: Vec): Run | null {
  const plain = LOOSE.filter(d => isPlain(d) && (d.maxSize ?? d.size).cols >= 2);
  // thin ones first: one can jump up through them
  const thin = plain.filter(d => probe({ ...variant(d, new Rng(1), 0), col: 12, row: 8 }).rest.every(c => c.kind === 'oneway'));
  const defs = thin.length ? thin : plain;
  if (!defs.length) return null;
  const def = rng.pick(defs), options: { piece: Piece; far: number }[] = [];
  const col = Math.floor((at.x + PLAYER_W / 2) / TILE), row = Math.floor((at.y + PLAYER_H) / TILE);
  for (const cols of [4, 3, 2]) for (let dr = 0; dr <= 4; dr++) for (let dc = -3; dc <= 3; dc++) {
    const piece = variant(def, rng, 0, { cols, rot: (def.rotations ?? [0])[0], origin: 'helper' });
    piece.col = col - (piece.cols >> 1) + dc;
    piece.row = row + dr;
    options.push({ piece, far: Math.abs(dr - 1) + Math.abs(dc) * 0.8 + (4 - piece.cols) * 0.7 });
  }
  options.sort((a, b) => a.far - b.far);
  const margin = run ? kept(board.level, run) : 0;
  let tries = 0;
  for (const { piece } of options) {
    if (!board.fits(piece)) continue;
    if (tries++ > 6) break;
    board.add(piece);
    const after = run ? check(board, run, margin) : solved(board.level);
    if (after) return after;
    if (run) board.remove(piece); else return null; // when mending, keep it and go on from there
  }
  return null;
}

const solved = (level: Level): Run | null => {
  const s = solve(level, { maxStates: STATES });
  return s.solved ? s : null;
};

/** Makes an impossible level possible: takes away what blocks it, or adds steps where the way ends. */
export function mend(board: Board, rng: Rng): Run | null {
  for (let i = 0; i < 8; i++) {
    const s = solve(board.level, { maxStates: STATES });
    if (s.solved && calmStart(board.level)) return s;
    const end = lastPoint(board.level, s.closest);
    const near = board.pieces.filter(p => !pieceDef(p.type).home && probe(p).hazards.length && distance(pieceRect(p), end) < 4 * TILE)
      .sort((a, b) => distance(pieceRect(a), end) - distance(pieceRect(b), end))[0];
    if (near && i % 2 === 0) { board.remove(near); continue; }
    const goal = { x: board.level.goal.col * TILE, y: board.level.goal.row * TILE }, far = Math.hypot(goal.x - end.x, goal.y - end.y) || 1;
    const by = Math.min(4 * TILE, far / 2);
    const done = bridge(board, null, rng, { x: end.x + ((goal.x - end.x) / far) * by, y: end.y + Math.max(-2 * TILE, Math.min(TILE, goal.y - end.y)) - TILE });
    if (done) return done;
  }
  return null;
}

function lastPoint(level: Level, inputs: readonly InputFrame[]): Vec {
  const path = track(level, inputs);
  return path[path.length - 1]!;
}
