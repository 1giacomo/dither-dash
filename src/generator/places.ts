import { COLS, PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps, pieceRect } from '../core/geometry';
import { Rng } from '../core/rng';
import type { InputFrame, Level, Rect, Vec } from '../core/types';
import { baseAt } from '../maps';
import { occupied } from '../pieces';
import { Board } from './board';
import { care } from './generate';
import { probe } from './probe';
import { proceed, replay, solve, track, withoutPowers } from './solve';

/**
 * Places for a bonus that is not a part of the level: somebody asleep, a parcel
 * coming down. Nothing is added to the level, so it plays out the same way. Proven
 * for each place: one can get there and still win, without any power-up.
 */
export interface PlaceOptions {
  seed: number;
  /** Ticks until there is something to get. The proof waits at the start for that long, then goes. */
  after?: number;
  /** Would like nothing solid above it, all the way up. */
  open?: boolean;
  /** Try this one first: it was good before the level changed. */
  keep?: Vec;
}

/** States that getting there, and getting to the goal from there, may cost. */
const FETCH_STATES = 700, ONWARD_STATES = 1300;
/** Places off the way to prove before taking one on it. */
const PROOFS = 5;
/** Tiles to keep away from the start and the goal. */
const FROM_START = 5, FROM_GOAL = 4;
/** px to keep away from everything deadly. */
const ROOM = 8;

const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
const body = ({ x, y }: Vec): Rect => ({ x, y, w: PLAYER_W, h: PLAYER_H });

/** Where somebody could stand (the top left corner of their box, as in PlayerState), or null when nothing can be proven. */
export function findPlace(level: Level, { seed, after = 0, open = false, keep }: PlaceOptions): Vec | null {
  const run = winning(level, after);
  if (!run) return null;
  const rng = new Rng(seed), off: { at: Vec; score: number }[] = [], on: typeof off = [];
  const path = track(level, run).slice(after), places = standable(level);
  for (const at of places) {
    const far = Math.min(...path.map(p => Math.hypot(p.x - at.x, p.y - at.y))) / TILE;
    const score = rng.range(0, 2) - Math.max(0, far - 6) * 0.4 + (open && isOpen(level, at) ? 1.5 : 0);
    (path.some(p => overlaps(body(p), body(at))) ? on : off).push({ at, score });
  }
  for (const list of [off, on]) list.sort((a, b) => b.score - a.score);
  // a small detour makes it a choice. Whatever lies on the way needs no other proof
  const candidates = [...off.slice(0, PROOFS), ...on.slice(0, 1)].map(s => s.at);
  if (keep && places.some(s => s.x === keep.x && s.y === keep.y)) candidates.unshift(keep);
  return candidates.find(at => canFetch(level, at, after, run)) ?? null;
}

/** Keys that win although nothing is pressed for the first `after` ticks, in the real level and without a power-up. */
function winning(level: Level, after: number): InputFrame[] | null {
  const bare = withoutPowers(level), known = solve(bare, { maxStates: 3600 }), wait = (n: number) => new Array<InputFrame>(n).fill(IDLE);
  const wins = (run: InputFrame[]): boolean => !!replay(bare, run) && (bare === level || !!replay(level, run));
  if (!known.solved) return null;
  if (!after) return wins(known.inputs) ? known.inputs : null;
  // what moves has to be in the right place again, so it may take a little longer
  for (let more = 0; more <= 180; more += 6) { const run = [...wait(after + more), ...known.inputs]; if (wins(run)) return run; }
  const other = proceed(bare, wait(after), null, { ...care(level.difficulty), maxStates: 2200, hint: known.inputs });
  return other.solved && wins(other.inputs) ? other.inputs : null;
}

/**
 * Is there a run that touches somebody standing there after `after` ticks and still wins, in the real level?
 * It leaves the winning run where that comes closest, so a trick that is hard to find need not be found again.
 */
export function canFetch(level: Level, at: Vec, after = 0, run = winning(level, after)): boolean {
  if (!run) return false;
  const bare = withoutPowers(level), box = body(at), path = track(bare, run), o = care(level.difficulty);
  if (path.some((p, i) => i >= after && overlaps(body(p), box))) return true;
  const target = { tile: { col: Math.floor((at.x + PLAYER_W / 2) / TILE), row: Math.floor((at.y + PLAYER_H / 2) / TILE) }, inAir: true, there: (p: Vec) => overlaps(body(p), box) };
  const leave = path.reduce((best, p, i) => (i >= after && i < run.length && Math.hypot(p.x - at.x, p.y - at.y) < Math.hypot(path[best]!.x - at.x, path[best]!.y - at.y) ? i : best), after);
  // a bit earlier is better: whoever is in mid-air already may not make it any more
  for (const from of [leave - 20, leave - 60]) {
    const got = proceed(bare, run.slice(0, Math.max(after, from)), target, { ...o, maxStates: FETCH_STATES });
    if (!got.solved) continue;
    const on = proceed(bare, got.inputs, null, { ...o, maxStates: ONWARD_STATES });
    if (on.solved && replay(level, on.inputs)) return true;
  }
  return false;
}

/** Every tile one can stand in safely, on ground that never moves. */
function standable(level: Level): Vec[] {
  const board = new Board(level), profiles = level.pieces.map(p => ({ p, is: probe(p) })), out: Vec[] = [];
  const spans = [...board.baseSpans, ...profiles.filter(({ is }) => is.inert && !is.hazards.length).flatMap(({ is }) => is.spans.filter(s => !s.bounce))];
  const deadly = [...board.base.filter(c => c.kind === 'hazard'), ...profiles.flatMap(({ is }) => is.hazards)];
  const away = (at: Vec, t: { col: number; row: number }, tiles: number): boolean => Math.hypot(at.x / TILE - t.col, (at.y + PLAYER_H) / TILE - t.row - 1) >= tiles;
  for (const s of spans) for (let col = 0; col < COLS; col++) {
    const at = { x: col * TILE + (TILE - PLAYER_W) / 2, y: s.y - PLAYER_H }, box = body(at);
    if (at.x < s.x0 || at.x > s.x1 || at.y < TILE || out.some(o => o.x === at.x && o.y === at.y)) continue;
    if (!away(at, level.start, FROM_START) || !away(at, level.goal, FROM_GOAL)) continue;
    if (board.base.some(c => c.kind !== 'hazard' && overlaps(c, box))) continue;
    if (deadly.some(h => overlaps(h, { x: box.x - ROOM, y: box.y - ROOM, w: box.w + 2 * ROOM, h: box.h + 2 * ROOM }))) continue;
    if (level.pieces.some(p => [pieceRect(p), ...occupied(p)].some(r => overlaps(r, box)))) continue;
    out.push(at);
  }
  return out;
}

const isOpen = (level: Level, at: Vec): boolean => {
  const { map } = new Board(level), col = Math.floor((at.x + PLAYER_W / 2) / TILE);
  for (let row = Math.floor(at.y / TILE); row >= 0; row--) if (baseAt(map, col, row) !== '.') return false;
  return true;
};
