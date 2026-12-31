import { COLS, HEIGHT, PLAYER_H, PLAYER_W, TILE, WIDTH } from '../core/constants';
import type { Collider, InputFrame, Level, PieceDef, PieceRuntime, PlayerState, SimEvent, SolveResult, Tile, Vec, World } from '../core/types';
import { overlaps } from '../core/geometry';
import { TUNING } from '../motion/tuning';
import { pieceDef } from '../pieces';
import { carries, isFrozen, wantsJump } from '../pieces/powers/act';
import { FREEZE, powerKind } from '../pieces/powers/kinds';
import { iceOf, inTheCold } from '../pieces/powers/ice';
import { cloneWorld, createWorld, stepWorld } from '../sim/world';
import { guide, type Guide } from './guide';
import { Heap } from './heap';
import { record, type Recording } from './record';
import { unpack } from './tape';
import { canClimb } from './walls';

export interface SolveOptions {
  /** Give up after this many states. The same number always gives the same answer. */
  maxStates?: number;
  /** Give up after this many milliseconds. Handy for debug mode; the generator never uses it, because it must be repeatable. */
  maxMs?: number;
  /** Keep this many px away from hazards, so the proof does not rely on perfect play. */
  margin?: number;
  /** False: never jump off a wall, for levels that should not ask for it. */
  walls?: boolean;
  /** A run that worked before something changed. The search sets out from along it. */
  hint?: readonly InputFrame[];
  /** Only ways that stay in here (the player's top-left corner). Left out: anywhere. */
  where?: (x: number, y: number) => boolean;
  /** False: only a way that needs no power-up counts, as if none were there. */
  powers?: boolean;
}

/** Somewhere to get to instead of the goal, for building a route step by step. */
export interface Target {
  /** For the sense of direction. */
  tile: Tile;
  /** `on`: the id of the piece the player stands on or just bounced off. 0 = the base, -1 = in the air. */
  there(player: Readonly<PlayerState>, on: number): boolean;
  /** Can be reached in mid-air. Otherwise `there` is only asked when the player stands on something. */
  inAir?: boolean;
}

export interface Solution extends SolveResult {
  /** When unsolved: the inputs that got closest to the goal. Shows where it goes wrong. */
  closest: InputFrame[];
  /** When solved: where the player ends up. */
  end?: Vec;
}

/** Ticks a decision lasts. Short enough to be precise, long enough for a human. */
const HOLD = 8;
/** Ticks a run may take: 40 seconds. */
const MAX_TICKS = 2400;
/** Above 1 the search rushes towards the goal instead of looking for the fastest way. */
const GREED = 3;
/** Moments that are looked at when it matters when everything gets frozen: how many, and how many ticks apart. */
const MOMENTS = 120, EVERY = 8;
/** Extra ticks per tile over nothing at all, while everything is frozen. This is what tells a good moment from a bad one. */
const GAP = 60;
/** How far things can be and still matter within one decision. */
const NEAR = 68, CELL = 32;
/** The same where power-ups lie around: dashes and blinks go further. */
const NEAR_WITH_POWER = 130;

const frame = (dir: number, run: boolean, jump: boolean, down = false): InputFrame =>
  ({ left: dir < 0, right: dir > 0, up: false, down, jump, run });

const IDLE = frame(0, false, false);
const RELEASE = [frame(-1, true, false), frame(0, false, false), frame(1, true, false)];
/** Something to do for the next few ticks. `press`: jump anew, letting go of the key first if it is still held. */
interface Move { input: InputFrame; press: boolean }
const hold = (dir: number, run: boolean, jump: boolean): Move => ({ input: frame(dir, run, jump), press: false });
const press = (dir: number, run: boolean): Move => ({ input: frame(dir, run, true), press: true });

/** All there is to do, with or without walking. Running and letting go in turn does nearly everything walking can. */
function moves(walking: boolean) {
  const steer = [hold(1, true, false), hold(-1, true, false), ...(walking ? [hold(1, false, false), hold(-1, false, false)] : []), hold(0, false, false)];
  const walk = (dir: number) => (walking ? [press(dir, false)] : []);
  return {
    ground: [...steer, press(1, true), press(-1, true), press(0, false), ...walk(1), ...walk(-1)],
    falling: steer,
    rising: [...steer, hold(1, true, true), hold(-1, true, true), hold(0, false, true)],
    /** Jump once more in mid-air. */
    again: [press(1, true), press(-1, true), press(0, false)],
    /** Off a wall on the left: away from it, or straight up to come back to it. */
    offLeft: [press(1, true), ...walk(1), press(0, false)],
    offRight: [press(-1, true), ...walk(-1), press(0, false)],
  };
}
const QUICK = moves(false), CLOSE = moves(true);
const DROP: Move = { input: frame(0, false, false, true), press: false };

/** Which side the wall is on that can be jumped off right now. 0 = none. Movement without wall jumps never has one. */
function wallOf(p: Readonly<PlayerState>): number {
  if (!canClimb || p.grounded) return 0;
  const { wall = 0, wallCoyote = 0 } = p as { wall?: number; wallCoyote?: number };
  return wall || Math.sign(wallCoyote);
}

interface Node {
  world: World;
  parent: Node | null;
  input: InputFrame;
  /** Instead of `input`: a stretch of the hint. */
  frames?: readonly InputFrame[];
  /** The jump key had to be let go for one tick first. */
  release: boolean;
  ticks: number;
}

export const FREEZES = `power.${powerKind(FREEZE)!.key}`;
const isPower = (type: string): boolean => !!pieceDef(type).pickUp;
/** The same level without anything to pick up. */
export const withoutPowers = (level: Level): Level =>
  level.pieces.some(p => isPower(p.type)) ? { ...level, pieces: level.pieces.filter(p => !isPower(p.type)) } : level;

/**
 * Can the level be beaten? Tries it with the real physics, first as if there
 * were no power-ups. A run found that way has to win with them lying there too.
 */
export function solve(level: Level, options: SolveOptions = {}): Solution {
  const bare = withoutPowers(level), first = attempt(bare, options), { where } = options;
  if (bare === level || options.powers === false) return first;
  if (first.solved) {
    const path = replay(level, first.inputs, options.margin, options.walls);
    if (path && (!where || path.every(p => where(p.x, p.y)))) return { ...first, path };
  }
  const maxMs = options.maxMs === undefined ? {} : { maxMs: options.maxMs / 2 };
  const second = attempt(level, { ...options, ...maxMs }), explored = first.explored + second.explored;
  return { ...second, explored, ...(second.solved && !first.solved ? { needsPower: true } : {}) };
}

function attempt(level: Level, options: SolveOptions): Solution {
  const { maxStates = 24000, maxMs = Infinity, where } = options, begun = performance.now();
  let explored = 0, closest: InputFrame[] = [];
  if (!options.hint && level.proof) {
    // The level says how it is done. Believed only when it works, and still a good start when it does not.
    const hint = unpack(level.proof), path = replay(level, hint, options.margin, options.walls);
    if (path && (!where || path.every(p => where(p.x, p.y)))) return { solved: true, inputs: hint.slice(0, path.length - 1), path, explored, closest };
    options = { ...options, hint };
  }
  // Quick first. If that finds nothing: look closer, and at last without any shortcuts.
  for (const [shortcuts, fine] of [[true, false], [true, true], [false, false]] as const) {
    const left = { ...options, maxStates: maxStates - explored, maxMs: maxMs - (maxMs < Infinity ? performance.now() - begun : 0) };
    if (left.maxStates <= 0 || left.maxMs <= 0) break;
    const found = search(level, left, shortcuts, fine);
    explored += found.explored;
    if (!found.solved) { closest = found.closest; if (fine) break; continue; }
    const path = replay(level, found.inputs, options.margin);
    if (path) return { ...found, path, explored };
  }
  return { solved: false, inputs: [], path: [], explored, closest };
}

/** Carries on from the end of `prefix` until the target is reached. `inputs` holds the prefix as well. */
export function proceed(level: Level, prefix: readonly InputFrame[], target: Target | null, options: SolveOptions): Solution {
  return search(level, options, true, false, prefix, target);
}

/** Plays the inputs from the start. Where they go when they win (with `margin` px to spare, and without `walls` no wall jumps), or null. */
export function replay(level: Level, inputs: readonly InputFrame[], margin = 0, walls = true): SolveResult['path'] | null {
  const w = careful(createWorld(level), margin), path = [{ x: w.player.x, y: w.player.y }];
  for (const input of inputs) {
    const events = stepWorld(w, input);
    path.push({ x: w.player.x, y: w.player.y });
    if (w.player.dead || wasHit(events) || (!walls && events.some(e => e.type === 'walljump'))) return null;
    if (w.player.finished) return path;
  }
  return null;
}

/** Where these inputs lead, win or lose. */
export function track(level: Level, inputs: readonly InputFrame[]): SolveResult['path'] {
  const w = createWorld(level), path = [{ x: w.player.x, y: w.player.y }];
  for (const input of inputs) { stepWorld(w, input); path.push({ x: w.player.x, y: w.player.y }); }
  return path;
}

/**
 * A shield kept the player alive. No proof may count on that:
 * with a bigger margin it happens where it would not in the real game.
 */
const wasHit = (events: readonly SimEvent[]): boolean => events.some(e => e.type === 'power' && e.what === 'hit');
/** Ticks the pieces have been moving. Less than world.tick when they were frozen for a while. */
const clockOf = (w: World): number => Math.round(w.time * 60);

/** A hazard with some room around it. The ice it may turn into stays as big as it is: there the feet have to be right. */
const grow = (c: Collider, by: number): Collider =>
  c.kind === 'hazard' && by ? { ...c, ice: iceOf(c), x: c.x - by, w: c.w + 2 * by, y: c.y - Math.min(by, 2), h: c.h + 2 * Math.min(by, 2) } : c;

function grown(def: PieceDef, by: number): PieceDef {
  const copy = Object.create(def) as PieceDef;
  copy.colliders = rt => def.colliders(rt).map(c => grow(c, by));
  return copy;
}

/** The same world with bigger hazards. */
function careful(w: World, margin: number): World {
  if (!margin) return w;
  w.base = w.base.map(c => grow(c, margin));
  w.pieces = w.pieces.map(rt => ({ ...rt, def: grown(rt.def, margin) }));
  return w;
}

/** Stands in for all recorded pieces. */
const TAPE = -7;
const isInert = (d: PieceDef) => !d.step && !d.onContact && !d.force && !d.pickUp;

/** Best-first search over short bursts of held keys. */
function search(level: Level, { maxStates = 24000, maxMs = Infinity, margin = 0, walls = true, hint, where }: SolveOptions, shortcuts: boolean, fine: boolean,
  prefix: readonly InputFrame[] = [], target: Target | null = null): Solution {
  const begun = maxMs < Infinity ? performance.now() : 0;
  // recordings are shared between levels, so the ids have to come from this one
  const first = createWorld(level), tapes = level.pieces.map(record), ids = level.pieces.map(p => p.id);
  // Gadgets that watch the player may answer to a jump in mid-air. The key counts a moment before they are reached.
  const watching = tapes.filter(t => t.def.role === 'gadget' && !t.independent).map(t => t.def.reach(t.piece))
    .map(r => ({ x: r.x - 8, y: r.y - 8, w: r.w + 16, h: r.h + 16 }));
  const busy = tapes.filter(t => t.moving).map(t => t.def.reach(t.piece)), timed: boolean[] = [];
  // it matters when everything is stopped, wherever that is
  if (busy.length) busy.push(...tapes.filter(t => t.def.type === FREEZES).map(t => t.def.reach(t.piece)));
  /** Is anything moving close enough for the moment to matter? Elsewhere one can just as well wait later. */
  const matters = (x: number, y: number): boolean => {
    if (!busy.length) return false;
    const col = Math.floor(x / 16), row = Math.floor(y / 16) + 8, here = { x: col * 16 - 44, y: (row - 8) * 16 - 44, w: 114, h: 118 };
    return timed[row * COLS + col] ??= busy.some(r => overlaps(r, here));
  };
  const base = first.base.map(c => grow(c, margin));
  const anyPower = tapes.some(t => t.def.pickUp);
  /** Can be handed over as part of the ground. Not what kills while power-ups are around: in the ground it would count as the void, which nothing protects from. */
  const inGround = (t: Recording) => isInert(t.def) && !(anyPower && t.colliders(0).some(c => c.kind === 'hazard'));
  const stay = (t: Recording) => t.colliders(0).map(c => grow(c, margin));
  const fixed: Collider[] = [...base, ...tapes.filter(inGround).flatMap(stay)].map((c, part) => ({ ...c, part }));
  /** The same for the sense of direction, which only has to know where things are. */
  const seen = [...fixed, ...tapes.filter(t => isInert(t.def) && !inGround(t)).flatMap(stay)];
  const lifts = tapes.flatMap(t => {
    const climb = t.def.force ? 4 : Math.max(0, ...t.footing.map(c => ((c.bounce ?? 0) ** 2) / (2 * TUNING.gravity * 16)));
    return climb > 3 || (t.def.role === 'gadget' && !isInert(t.def)) ? [{ area: t.def.reach(t.piece), climb: Math.max(3, climb) }] : [];
  });
  const goal = target?.tile ?? level.goal;
  /** What freezes everything, unless it is the goal itself. */
  const freezes = level.pieces.flatMap(p => (p.type === FREEZES && !(p.col === goal.col && p.row === goal.row) ? [{ id: p.id, x: p.col * TILE + 3, y: p.row * TILE + 1 }] : []));
  const walking = guide({
    goal, fixed: seen, lifts,
    // with one of those around it pays to know where there is no way without
    gaps: freezes.length ? GAP : 0,
    footing: [...first.base, ...tapes.filter(t => !t.moving).flatMap(t => t.colliders(0))],
    movers: tapes.filter(t => t.moving && t.footing.length).map(t => (tick: number) => t.colliders(tick)),
    passing: tapes.filter(t => t.moving).flatMap(t => t.footing),
    ...(where ? { where } : {}),
  });
  // whoever can fly or jump in mid-air needs nothing to jump from
  const flying = anyPower ? guide({ goal, fixed: seen, footing: [], needsFooting: false, ...(where ? { where } : {}) }) : walking;
  // While everything is frozen it is known exactly what is where, and what kills is ground and walls as well.
  // Either there is a way through that, or one has to wait until it thaws
  const icy = new Map<number, Guide>();
  const inIce = (tick: number): Guide => {
    const moment = busy.length ? tick & ~3 : 0;
    let found = icy.get(moment);
    if (!found) {
      const cold = [...first.base, ...tapes.flatMap(t => inTheCold(t.colliders(moment)))];
      // a beam in the middle of its tiles holds the player up in the tiles above
      icy.set(moment, found = guide({ goal, fixed: cold, footing: cold.map(c => ({ ...c, y: Math.round(c.y / TILE) * TILE })), gaps: GAP, ...(where ? { where } : {}) }));
    }
    return found;
  };
  // The right moment to stop everything: for each of them, and from any time on, the earliest that one could be at the goal
  const chances = new Map<number, Float32Array>();
  const chance = ({ id, x, y }: (typeof freezes)[number]): Float32Array => {
    let list = chances.get(id);
    if (!list) {
      chances.set(id, list = new Float32Array(MOMENTS + 1).fill(Infinity));
      for (let m = MOMENTS - 1; m >= 0; m--) list[m] = Math.min(list[m + 1]!, m * EVERY + inIce(m * EVERY).from(x, y));
    }
    return list;
  };
  const compass = { of: (w: World) => {
    const p = w.player, tick = clockOf(w), walk = walking.of(p, tick);
    if (carries(p)) return Math.min(walk, flying.from(p.x, p.y));
    if (isFrozen(p)) return Math.min(walk + p.powerLeft * 60, inIce(tick).of(p, tick));
    let best = walk;
    for (const f of freezes) {
      if (!w.pieces.find(rt => rt.piece.id === f.id)?.state.there) continue;
      const there = Math.max(Math.abs(p.x - f.x), Math.abs(p.y - f.y)) / TUNING.run * 60;
      best = Math.min(best, chance(f)[Math.min(MOMENTS, Math.ceil((tick + there) / EVERY))]! - tick);
    }
    return best;
  } };
  const wide = anyPower ? NEAR_WITH_POWER : NEAR;

  // Pieces that can never change become part of the ground, those that ignore the
  // player come from a recording, and only what is near gets checked.
  let look: ((x: number, y: number) => void) | null = null;
  let reacting = tapes, owners: number[] = [], tapedIds: number[] = [];
  if (shortcuts) {
    const across = Math.ceil(WIDTH / CELL), down = Math.ceil(HEIGHT / CELL);
    const inCell = (list: readonly Collider[], cell: number) => {
      const x = (cell % across) * CELL, y = Math.floor(cell / across) * CELL;
      return list.filter(c =>
        c.x < x + CELL + PLAYER_W + wide && c.x + c.w > x - wide && c.y < y + CELL + PLAYER_H + wide && c.y + c.h > y - wide);
    };
    const ground: Collider[][] = [];
    const taped = tapes.filter(t => t.independent && !inGround(t));
    reacting = tapes.filter(t => !t.independent);
    owners = [...base.map(() => 0), ...tapes.flatMap((t, i) => (inGround(t) ? t.colliders(0).map(() => ids[i]!) : []))];
    tapedIds = taped.map(t => ids[tapes.indexOf(t)]!);
    first.pieces = first.pieces.filter((_, i) => !tapes[i]!.independent).map(rt => (margin ? { ...rt, def: grown(rt.def, margin) } : rt));

    let cell = 0;
    const all: Collider[][] = [], near: Collider[][][] = [];
    const now = (tick: number): Collider[] => {
      const list = all[tick] ??= taped.flatMap((t, i) => t.colliders(tick).map(c => ({ ...grow(c, margin), part: i * 1000 + c.part })));
      return (near[tick] ??= [])[cell] ??= inCell(list, cell);
    };
    if (taped.length) {
      // these get the real piece, because some only push whoever stands on them and look for their own id
      const pushing = taped.filter(t => t.def.force).map(t => ({ tape: t, rt: { piece: level.pieces[tapes.indexOf(t)]!, def: t.def, state: {} } as PieceRuntime }));
      const def = {
        step: (rt: PieceRuntime) => { rt.state.t = (rt.state.t as number) + 1; },
        colliders: (rt: PieceRuntime) => now(rt.state.t as number),
        force: pushing.length ? (rt: PieceRuntime, player: World['player'], world: World) => {
          const sum = { x: 0, y: 0 }, who = player.groundPiece === TAPE ? { ...player, groundPiece: tapedIds[Math.floor(player.groundPart / 1000)]! } : player;
          for (const { tape, rt: one } of pushing) {
            one.state = tape.state(rt.state.t as number);
            const f = tape.def.force!(one, who, world);
            if (f) { sum.x += f.x; sum.y += f.y; }
          }
          return sum;
        } : undefined,
      } as unknown as PieceDef;
      first.pieces.push({ piece: { id: TAPE } as PieceRuntime['piece'], def, state: { t: 0 } });
    }
    look = (x, y) => {
      cell = Math.max(0, Math.min(down - 1, Math.floor(y / CELL))) * across + Math.max(0, Math.min(across - 1, Math.floor(x / CELL)));
      first.base = ground[cell] ??= inCell(fixed, cell);
    };
  } else careful(first, margin);

  const can = fine || !shortcuts ? CLOSE : QUICK;
  const grid = fine ? 4 : 8, slot = fine ? 8 : 15, vStep = fine ? 45 : 90;
  const bucket = (w: World): number => {
    const p = w.player;
    let key = Math.round(p.x / grid) * 320 + Math.max(0, Math.min(319, Math.round(p.y / grid) + 80));
    key = key * 16 + Math.max(0, Math.min(15, Math.round(p.vx / vStep) + 7));
    key = key * 16 + Math.max(0, Math.min(15, Math.round(p.vy / 90) + 8));
    key = key * 4 + (p.grounded ? 2 : 0) + (p.jumping ? 1 : 0);
    key = key * 3 + wallOf(p) + 1;
    const clock = clockOf(w);
    key = key * 256 + ((isFrozen(p) && busy.length) || matters(p.x, p.y) ? Math.floor(clock / slot) & 255 : 0);
    // pieces the player has set off: compare them with how they would be if left alone
    let hash = 0;
    for (let i = 0; i < reacting.length; i++) {
      const now = w.pieces[i]!.state, then = reacting[i]!.state(clock);
      for (const k in now) if (now[k] !== then[k]) hash = (Math.imul(hash, 31) + coarse(now[k]!) + i * 7 + 1) & 0xfff;
    }
    if (p.power || p.dash || p.safe) {
      const mine = p.power * 64 + (p.powerOn || p.dash ? 32 : 0) + (p.safe ? 16 : 0) + Math.min(15, Math.ceil((p.power ? p.powerLeft / (p.powerFull || 1) : p.safe) * (fine ? 12 : 6)));
      hash = (Math.imul(hash, 31) + Math.imul(mine + 1, 0x9e3779b1 >>> 8)) & 0xfff;
    }
    return key * 4096 + hash;
  };

  /** Could the player drop through what they stand on? Not when it is known to be solid. */
  const canDrop = (p: Readonly<PlayerState>) => !look || p.groundPiece !== 0 || fixed[p.groundPart]?.kind !== 'solid';
  /** Which piece holds the player up, seen through the shortcuts. */
  const standsOn = (w: World, events: readonly SimEvent[]): number => {
    const { grounded, groundPiece, groundPart } = w.player;
    if (grounded) return groundPiece === TAPE ? tapedIds[Math.floor(groundPart / 1000)]! : groundPiece === 0 ? owners[groundPart] ?? 0 : groundPiece;
    if (!events.some(e => e.type === 'bounce')) return -1;
    const feet = { x: w.player.x - 2, y: w.player.y, w: PLAYER_W + 4, h: PLAYER_H + 12 };
    return ids[tapes.findIndex(t => overlaps(feet, t.def.reach(t.piece)))] ?? -1;
  };
  const arrived = target
    ? (w: World, events: readonly SimEvent[]) => { const on = standsOn(w, events); return (on >= 0 || !!target.inAir) && target.there(w.player, on); }
    : (w: World) => w.player.finished;

  for (const input of prefix) {
    if (look) look(first.player.x, first.player.y);
    if (wasHit(stepWorld(first, input))) return { solved: false, inputs: [], path: [], explored: 0, closest: [] };
  }
  if (first.player.dead || first.player.finished) return { solved: false, inputs: [], path: [], explored: 0, closest: [] };
  const heap = new Heap<Node>(), visited = new Set<number>([bucket(first)]);
  heap.push({ world: first, parent: null, input: IDLE, release: false, ticks: 0 }, GREED * compass.of(first));
  let explored = 0, nearest = heap.first(), least = Infinity;
  if (hint?.length) {
    let last: Node = { world: first, parent: null, input: IDLE, release: false, ticks: 0 };
    for (let t = 0; t < hint.length; t += HOLD) {
      const w = cloneWorld(last.world), q = w.player, frames = hint.slice(t, t + HOLD);
      if (look) { look(q.x, q.y); w.base = first.base; }
      const events = frames.flatMap(input => stepWorld(w, input));
      if (q.dead || q.finished || wasHit(events) || (!walls && events.some(e => e.type === 'walljump')) || (where && !where(q.x, q.y))) break;
      last = { world: w, parent: last, input: IDLE, frames, release: false, ticks: frames.length };
      visited.add(bucket(w));
      heap.push(last, w.tick + GREED * compass.of(w));
    }
  }
  for (let node = heap.pop(); node; node = heap.pop()) {
    if (explored >= maxStates) break;
    if (maxMs < Infinity && (explored & 63) === 0 && performance.now() - begun > maxMs) break;
    const from = node.world, p = from.player;
    if (look) { look(p.x, p.y); from.base = first.base; }
    const canJump = p.grounded || p.coyote > 0, wall = canJump ? 0 : wallOf(p);
    let options = canJump ? can.ground : p.jumping ? can.rising : can.falling;
    if (p.powerOn) options = can.rising;
    if (wall && walls) options = [...options, ...(wall < 0 ? can.offLeft : can.offRight)];
    else if (!canJump && wantsJump(p)) options = [...options, ...can.again];
    else if (!canJump && watching.some(r => overlaps(r, { x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H }))) options = [...options, ...can.again];
    for (let i = p.grounded && canDrop(p) ? -1 : 0; i < options.length; i++) {
      const { input, press } = i < 0 ? DROP : options[i]!;
      const w = cloneWorld(from), q = w.player;
      const release = press && q.jumpHeld;
      let ticks = 0, spoiled = false;
      if (release) { spoiled = wasHit(stepWorld(w, RELEASE[(input.right ? 1 : 0) - (input.left ? 1 : 0) + 1]!)); ticks++; }
      const wasGrounded = q.grounded && !input.jump;
      let done = false, onWall = wallOf(q);
      while (!spoiled && ticks < HOLD && !q.dead && !q.finished) {
        const events = stepWorld(w, input);
        ticks++;
        // a jump pressed a moment too early can still turn into one off a wall
        if (wasHit(events) || (!walls && events.some(e => e.type === 'walljump'))) { spoiled = true; break; }
        if (!q.dead && arrived(w, events)) { done = true; break; }
        // decide again the moment the feet touch or leave something, or a wall comes within reach
        if (q.grounded !== wasGrounded) break;
        const now = wallOf(q);
        if (now && !onWall && ticks > 1) break;
        onWall = now;
      }
      explored++;
      if (spoiled) continue;
      if (done) return { solved: true, inputs: [...prefix, ...unwind({ world: w, parent: node, input, release, ticks })], path: [], explored, closest: [], end: { x: q.x, y: q.y } };
      if (q.dead || q.finished || w.tick > MAX_TICKS || (where && !where(q.x, q.y))) continue;
      const key = bucket(w);
      if (visited.has(key)) continue;
      visited.add(key);
      const next = { world: w, parent: node, input, release, ticks }, left = compass.of(w);
      if (q.grounded && left < least) { least = left; nearest = next; }
      heap.push(next, w.tick + GREED * left);
    }
  }
  return { solved: false, inputs: [], path: [], explored, closest: [...prefix, ...(nearest ? unwind(nearest) : [])] };
}

/** Fine near zero, coarse for big numbers. */
const coarse = (v: number | boolean): number =>
  typeof v === 'boolean' ? (v ? 1 : 0) : Math.sign(v) * Math.floor(Math.log2(1 + Math.abs(v) * 4));

function unwind(last: Node): InputFrame[] {
  const inputs: InputFrame[] = [], nodes: Node[] = [];
  for (let n: Node | null = last; n?.parent; n = n.parent) nodes.push(n);
  for (const n of nodes.reverse()) if (n.frames) inputs.push(...n.frames); else for (let t = 0; t < n.ticks; t++) {
    inputs.push(t === 0 && n.release ? { ...n.input, jump: false, run: n.input.left || n.input.right } : { ...n.input });
  }
  return inputs;
}
