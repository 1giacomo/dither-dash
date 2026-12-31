import { PLAYER_H, PLAYER_W } from '../core/constants';
import { overlaps } from '../core/geometry';
import { Rng } from '../core/rng';
import type { GenerateOptions, InputFrame, Level, MapDef, Piece, PieceDef, Tile, Vec } from '../core/types';
import { allShapes } from '../maps';
import { landmarksOf, occupied, pieceDef } from '../pieces';
import { Board } from './board';
import { isBarrier, plug } from './block';
import { fill } from './fill';
import { offerIce, type Shortcut } from './ice';
import { addPowers } from './powers';
import { probe } from './probe';
import { buildRoute } from './route';
import { replay, solve, withoutPowers } from './solve';
import { pack } from './tape';
import { kind, leads, LOOSE, pickTheme, type Theme } from './theme';
import { calmStart, placeTrouble } from './trouble';
import { canClimb, climbs } from './walls';

/** px a proven run stays away from hazards: generous when gentle, tight when brutal. */
export const safety = (difficulty: number): number => Math.round(4 - 3 * difficulty);
/** What every proof of a level has to respect. */
export const care = (difficulty: number): { margin: number; walls: boolean } => ({ margin: safety(difficulty), walls: climbs(difficulty) });
/** The same for the last check. What is solved within this is also solved with the solver's usual, bigger limit. */
const FINAL_STATES = 7200;

/**
 * The last word on a level: beaten from nothing, by the solver as debug mode uses it, and gentle ones without wall jumps too.
 * Returns the runs that did it, or null. Never with the help of a power-up: those are a bonus.
 */
export function winningRuns(level: Level, walls = climbs(level.difficulty)): InputFrame[][] | null {
  const runs: InputFrame[][] = [];
  for (const o of walls || !canClimb ? [{}] : [{}, { walls }]) {
    const found = solve(level, { ...o, powers: false, maxStates: FINAL_STATES });
    if (!found.solved) return null;
    runs.push(found.inputs);
  }
  return runs;
}
export const beatable = (level: Level, walls?: boolean): boolean => !!winningRuns(level, walls);
/** How much danger a level may hold. */
const allowance = (difficulty: number): number => 0.4 + 4.9 * difficulty;
/** What a finished level should at least have of it. The gentlest may be harmless. */
const atLeast = (difficulty: number): number => (difficulty < 0.2 ? 0 : 0.35 * allowance(difficulty));
/** How many pieces a new level has at least, wherever there is room. */
const enoughOf = (difficulty: number): number => 14 + Math.round(6 * difficulty);
const DRAFTS = 2;
/** Ideas for things that take several pieces, for one level. Most come to nothing, and nobody likes to wait. */
const BUDGET = 60;
/** Drafts that may be about such a thing. The rest are for plain ones, so that there is always something to choose from. */
const STUNT_DRAFTS = 12;
/** A first draft this interesting needs no second one to compare with. */
const goodEnough = (difficulty: number): number => 8 + 3 * difficulty;
/** States a check may cost. Enough for anything a person would enjoy. */
export const STATES = 3600;
/** The same for finding a way around one new piece, starting from the run before. */
export const DETOUR_STATES = 600;

export interface Run {
  inputs: InputFrame[]; path: Vec[];
}
interface Draft { level: Level; board: Board; theme: Theme; run: Run; score: number; teams: Piece[][] }

/** Builds a level that is proven to be beatable. The same options always build the same level. */
export function generate({ map: whole, seed, difficulty: wanted }: GenerateOptions): Level {
  const difficulty = Math.max(0, Math.min(1, wanted)), rng = new Rng(mix(seed, whole.id));
  // some maps are made of parts, which can be put together in many ways
  const map = whole.shapes ? rng.pick(allShapes(whole)) : whole;
  // a few ways through, and the most interesting one wins
  const drafts: Draft[] = [], tame: Level[] = [];
  // Most levels are about something that takes several pieces at once. It can take a while to come up with one.
  const budget = { ideas: rng.chance(0.55 + 0.35 * difficulty) ? BUDGET : 0 };
  for (let attempt = 0; attempt < 24; attempt++) {
    const trick = budget.ideas > 0 && attempt < STUNT_DRAFTS, open = trick ? unsolved(map, rng) : null;
    const { start, goal, short = false } = open ?? ends(map, rng), stunts = open ? (difficulty > 0.6 && rng.chance(0.3) ? 2 : 1) : 0;
    const draft = compose({ mapId: map.id, seed, difficulty, start, goal, pieces: landmarksOf(map, short) }, new Rng(rng.int(0, 0xffffffff)), attempt, stunts, budget);
    if (draft) drafts.push(draft);
    if (stunts && !draft?.teams.length) continue;
    if (drafts.length < DRAFTS && !(draft && draft.score >= goodEnough(difficulty))) continue;
    drafts.sort((a, b) => b.score - a.score);
    const best = drafts.shift()!, level = finish(best, rng);
    if (level && (level.teams || dangerOf(level) >= atLeast(difficulty))) return withBonus(level, rng);
    // too little of the trouble stayed: only good enough when nothing better comes along
    if (level && tame.push(level) >= 3 && (budget.ideas <= 0 || attempt >= STUNT_DRAFTS)) break;
  }
  if (!tame.length && drafts[0]) tame.push(...[finish(drafts[0], rng)].filter(l => l !== null));
  const best = tame.sort((a, b) => dangerOf(b) - dangerOf(a))[0];
  return best ? withBonus(best, rng) : simplest({ map, seed, difficulty }, rng);
}

/** The very last step: something to pick up, now and then. Nothing may change afterwards, because it is proven against the finished level. */
function withBonus(level: Level, rng: Rng): Level {
  const { difficulty } = level, runs = winningRuns(level), margin = safety(difficulty), walls = climbs(difficulty);
  if (!runs) return level;
  // Few levels have a place for a shortcut of ice, so it is always worth a look. It has dice of its own: all other levels stay what they are
  if (!iceShortcut(level, new Rng(mix(level.seed, `${level.mapId} ice`)), runs[0]!)) addPowers(new Board(level), rng, runs, margin, walls);
  return level;
}

/** Adds a shortcut of ice to a finished level, and keeps its proof up to date. Null when there is no place for one. */
export function iceShortcut(level: Level, rng: Rng, inputs: InputFrame[], walls = climbs(level.difficulty)): Shortcut | null {
  const { difficulty, teams } = level, board = new Board(level), margin = [safety(difficulty), 1].find(m => replay(withoutPowers(level), inputs, m)) ?? 0;
  const found = offerIce(board, rng, inputs, {
    margin, walls,
    around: (run, added) => check(board, run, margin, added),
    fine: run => {
      // without a head start, as in the last check of any level
      const bare = { ...withoutPowers(level), proof: undefined }, runs = winningRuns(bare, walls);
      return runs && (!teams || stillNeeded(bare, teams, run.inputs).length === teams.length) ? runs : null;
    },
  });
  if (found && found.run.inputs !== inputs) level.proof = pack(found.run.inputs);
  return found;
}

/** The same seed must not mean the same pieces on every map. */
const mix = (seed: number, text: string): number => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0, seed >>> 0);

interface Ends { start: Tile; goal: Tile; /** The map's machine works a shorter shift. */ short?: boolean }
const known = new WeakMap<MapDef, Map<string, boolean>>();
/** Is the map's own machine enough to get from here to there? Worked out when it is asked for, because it takes a while. */
function enough(map: MapDef, { start, goal, short = false }: Ends): boolean {
  if (!known.has(map)) known.set(map, new Map());
  const list = known.get(map)!, key = [start.col, start.row, goal.col, goal.row, short].join();
  let is = list.get(key);
  if (is === undefined) list.set(key, is = solve({ mapId: map.id, seed: 0, difficulty: 0.5, start, goal, pieces: landmarksOf(map, short) }, { maxStates: AROUND }).solved);
  return is;
}
/**
 * A start and a goal between which a map's own machine is not enough. Only
 * there can something else be needed, so only there is it worth inventing a
 * trick. When it always is enough, those for its shorter shift. Null when even
 * that one does it all.
 */
function unsolved(map: MapDef, rng: Rng): Ends | null {
  if (!map.landmarks?.length) return ends(map, rng);
  const all = rng.shuffle(map.starts.flatMap(start => map.goals.map(goal => ({ start, goal }))));
  const shifts = map.landmarks.some(l => l.short) ? [false, true] : [false];
  for (const short of shifts) for (const e of all) if (!enough(map, { ...e, short })) return { ...e, short };
  return null;
}

/** Any start and goal, but rather far apart than close together. */
function ends(map: MapDef, rng: Rng): Ends {
  const pairs = [0, 1].map(() => ({ start: rng.pick(map.starts), goal: rng.pick(map.goals) }));
  const far = ({ start, goal }: (typeof pairs)[number]) => Math.hypot(start.col - goal.col, 1.5 * (start.row - goal.row));
  return rng.chance(0.7) ? pairs.reduce((a, b) => (far(b) > far(a) ? b : a)) : pairs[0]!;
}

/** Adds the trouble. Null when the solver cannot find a way without a head start. */
function finish({ level, board, theme, run: found, teams }: Draft, rng: Rng): Level | null {
  const { difficulty } = level, margin = safety(difficulty), bare = [...level.pieces];
  // Things the run never touches make a level easier than it looks.
  const run = rng.chance(difficulty) ? prune(board, found, rng, margin) : found;
  let steps = level.pieces.length;
  let last = addTrouble(board, theme, rng, run, allowance(difficulty) - dangerOf(level));
  if (teams.length) {
    // some trouble can be stood on, or pushes the right way: then there may be a new way around
    const whole = teams.every(t => t.every(p => level.pieces.includes(p))) && closeShortcuts(board, theme, rng, last, teams.flat());
    // without it all the level was fine, and a trick is trouble enough
    if (!whole) { board.reset(bare); last = found; }
    // other ways are welcome, but not one that does without the trick
    const before = [...level.pieces], { steps: ways, rest } = fill(board, theme, rng, last, { difficulty, margin, most: enoughOf(difficulty), maxStates: STATES });
    // with steps gone the run may go another way, so it has to win once more
    const holds = () => !!replay(level, last.inputs, margin) && teams.every(team => stillNeeded(level, [team.map(p => p.id)], last.inputs).length);
    if (ways.length + rest.length && !holds()) {
      board.reset([...before, ...rest.filter(p => pieceDef(p.type).role === 'hazard')]);
      if (board.loose() || level.pieces.length > before.length && !holds()) board.reset(before);
    }
    level.proof = pack(last.inputs);
  } else {
    const doors = level.pieces.slice(0, steps).filter(p => leads(pieceDef(p.type)));
    last = dropDoors(board, last, margin);
    steps -= doors.filter(p => !level.pieces.includes(p)).length;
    fill(board, theme, rng, last, { difficulty, margin, most: enoughOf(difficulty), maxStates: STATES });
    // So far every proof had a head start. If the solver needs one, the way is too hard to find.
    let restored = false;
    for (let off = 1; !beatable(level); off *= 2) {
      // take back the newest trouble, more of it each time, then what was pruned. After that there is nothing left to try
      if (restored) return null;
      if (level.pieces.length > steps) level.pieces.length = Math.max(steps, level.pieces.length - off);
      else if (level.pieces.length < bare.length) { board.reset(bare); restored = true; }
      else return null;
    }
    level.proof = pack(replay(level, last.inputs, margin) ? last.inputs : solve(level, { maxStates: FINAL_STATES }).inputs);
  }
  tidy(level);
  if (teams.length) level.teams = teams.map(t => t.map(p => p.id));
  return level;
}

/** A portal that is not the way on only confuses. */
export function dropDoors(board: Board, run: Run, margin: number, keep: readonly number[] = []): Run {
  for (const p of board.pieces.filter(p => leads(pieceDef(p.type)) && p.origin !== 'edited' && !keep.includes(p.id))) {
    const at = board.pieces.indexOf(p);
    board.pieces.splice(at, 1);
    const next = check(board, run, margin);
    if (next) run = next; else board.pieces.splice(at, 0, p);
  }
  return run;
}

/** Which teams still have only members that are needed, looking for ways around with a head start. */
export const stillNeeded = (level: Level, teams: readonly number[][], hint: readonly InputFrame[]): number[][] =>
  teams.filter(ids => ids.every(id => level.pieces.some(p => p.id === id)
    && !solve({ ...level, pieces: level.pieces.filter(p => p.id !== id) }, { maxStates: AROUND, hint }).solved));

const tidy = (level: Level): Level => { level.pieces.forEach((p, i) => { p.id = i + 1; }); return level; };

/** One try at a way through. Null when it does not work out. */
function compose(level: Level, rng: Rng, attempt: number, stunts: number, budget: { ideas: number }): Draft | null {
  const { difficulty } = level, theme = pickTheme(rng, difficulty), board = new Board(level);
  // Something big in the middle first, so that the route has to deal with it.
  if (attempt < 12 && rng.chance(0.15 + 0.6 * difficulty)) centrepiece(board, theme, rng);
  const detours = rng.int(1, 3), margin = safety(difficulty);
  const route = buildRoute(board, theme, rng, { difficulty, detours: stunts ? Math.min(1, detours) : detours, margin, stunts, budget, maxPieces: 11 + Math.round(3.6 * difficulty) + stunts });
  const path = route && replay(level, route.inputs, margin);
  if (!path || !calmStart(level) || (stunts && !route.teams.length)) return null;
  const teams = route.teams.length && closeShortcuts(board, theme, rng, { inputs: route.inputs, path }, route.teams.flat()) ? route.teams : [];
  // Players find shortcuts. So does the solver, and trouble belongs where people really go.
  const run = solve(level, { ...care(difficulty), maxStates: STATES, ...(teams.length ? { hint: route.inputs } : {}) });
  if (!run.solved) return null;
  return { level, board, theme, run, teams, score: interest(level, run.path) + 6 * teams.length + rng.range(0, 1.5) };
}

/** What can be put in somebody's way. */
export const plugsFor = (hazards: readonly PieceDef[]): PieceDef[] => [...hazards, ...LOOSE.filter(isBarrier)];
/** States for finding a way around a tool, and ways around that get closed before giving up. */
const AROUND = 5800, CLOSE = 6;

/**
 * Plays against its own level: looks for ways that do without one of these
 * pieces and closes them. True when none of them can be left out any more.
 */
export function closeShortcuts(board: Board, theme: Theme, rng: Rng, keep: Run, needed: readonly Piece[]): boolean {
  const { level } = board, { difficulty } = level, before = [...board.pieces];
  const left = [...needed];
  for (let closed = 0; left.length;) {
    const tool = left[0]!;
    const around = solve({ ...level, pieces: level.pieces.filter(p => p !== tool) }, { maxStates: AROUND, hint: keep.inputs });
    if (!around.solved) { left.shift(); continue; }
    if (closed++ >= CLOSE || !plug(board, rng, around, keep, { difficulty, margin: safety(difficulty), plugs: plugsFor(theme.hazards) })) { board.reset(before); return false; }
  }
  return true;
}

export const dangerOf = (level: Level): number =>
  level.pieces.reduce((n, p) => n + pieceDef(p.type).danger, 0);

/** Spends the danger budget near the route, one proven step at a time. */
export function addTrouble(board: Board, theme: Theme, rng: Rng, run: Run, budget: number): Run {
  const { level } = board, { difficulty } = level, margin = safety(difficulty);
  const gadgets = rng.int(difficulty < 0.3 ? 0 : 1, 2);
  let placedGadgets = board.pieces.filter(p => pieceDef(p.type).role === 'gadget').length;
  for (let i = 0, failed = 0; i < 24 && budget > 0.08 && failed < 4; i++) {
    const few = (type: string) => board.pieces.filter(p => p.type === type).length < 3 + Math.round(difficulty);
    const gadget = placedGadgets < gadgets && theme.gadgets.length > 0 && rng.chance(0.5);
    const defs = (gadget ? theme.gadgets : theme.hazards).filter(d => d.danger <= budget + 0.12 && few(d.type));
    const blocking = !gadget && rng.chance(0.25 + 0.6 * difficulty);
    const found = placeTrouble(board, defs, rng, { difficulty, ...run, blocking });
    if (!found) { failed++; continue; }
    board.add(found.piece);
    const next = check(board, run, margin, found.piece);
    if (!next) { board.remove(found.piece); failed++; continue; }
    run = next;
    budget -= Math.max(0.1, pieceDef(found.piece.type).danger);
    if (gadget) placedGadgets++;
  }
  return run;
}

/** Still beatable? First with the run we have, then by searching for another one. `added` is what is new. */
export function check(board: Board, run: Run, margin: number, added?: Piece): Run | null {
  const { level } = board;
  if (!added && board.loose()) return null;
  if ((!added || pieceDef(added.type).role !== 'hazard') && !calmStart(level)) return null;
  const again = replay(level, run.inputs, margin);
  if (again) return { ...run, path: again };
  // a way around should not be much harder to find than the way before
  const found = solve(level, { ...care(level.difficulty), margin, maxStates: DETOUR_STATES, hint: run.inputs });
  return found.solved ? found : null;
}

/** Takes away things to stand on that the run does not need. */
function prune(board: Board, run: Run, rng: Rng, margin: number): Run {
  let left = 2;
  for (const p of rng.shuffle(board.pieces)) {
    if (!left || board.pieces.length <= 3) break;
    if (pieceDef(p.type).role !== 'support' || pieceDef(p.type).home) continue;
    board.remove(p);
    const next = check(board, run, margin);
    if (next) { run = next; left--; } else board.pieces.push(p);
  }
  return run;
}

function centrepiece(board: Board, theme: Theme, rng: Rng): void {
  const { start, goal } = board.level, mid = { x: (start.col + goal.col) * 8, y: Math.min(200, (start.row + goal.row) * 8) };
  const free = theme.hazards.filter(d => !d.needsSurface);
  const path = Array.from({ length: 24 }, () => ({ x: mid.x + rng.range(-60, 60), y: mid.y + rng.range(-70, 20) }));
  const found = placeTrouble(board, free, rng, { difficulty: Math.max(0.5, board.level.difficulty), inputs: [], path });
  if (found) board.add(found.piece);
}

/** A guess at how good a level is to play: a varied way with different things on it. */
export function interest(level: Level, path: readonly Vec[]): number {
  const seconds = path.length / 60;
  let turns = 0, low = 999, high = 0, dir = 0;
  for (let i = 12; i < path.length; i += 12) {
    const d = Math.sign(path[i]!.x - path[i - 12]!.x);
    if (d && dir && d !== dir) turns++;
    dir = d || dir;
    low = Math.min(low, path[i]!.y); high = Math.max(high, path[i]!.y);
  }
  const touched = new Set<string>();
  for (const p of level.pieces) {
    const zones = occupied(p).map(r => ({ x: r.x - 16, y: r.y - 16, w: r.w + 32, h: r.h + 32 }));
    if (path.some(v => zones.some(z => overlaps({ x: v.x, y: v.y, w: PLAYER_W, h: PLAYER_H }, z)))) touched.add(p.type);
  }
  const lively = [...touched].filter(t => !kind(pieceDef(t)).inert || probe(level.pieces.find(p => p.type === t)!).bounce).length;
  return Math.min(seconds, 9) * 0.9 + Math.min(turns, 4) * 0.6 + Math.min(high - low, 160) / 50 + touched.size * 0.8 + lively;
}

/** Plain steps, close together. Boring, but it always works. */
function simplest({ map, seed, difficulty }: GenerateOptions, rng: Rng): Level {
  for (let i = 0; i < 200; i++) {
    const level: Level = { mapId: map.id, seed, difficulty, start: rng.pick(map.starts), goal: rng.pick(map.goals), pieces: landmarksOf(map) };
    const theme = pickTheme(rng, 0), plain = { ...theme, special: theme.plain, gadgets: [] };
    if (buildRoute(new Board(level), plain, rng, { difficulty: i < 100 ? 0 : 0.5, detours: 0, maxPieces: 14, margin: 1 }) && beatable(level, i >= 100)) return tidy(level);
  }
  throw new Error(`No way to get from a start to a goal on the map "${map.id}"`);
}
