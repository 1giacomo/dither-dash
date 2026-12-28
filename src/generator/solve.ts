import { HEIGHT, PLAYER_H, PLAYER_W, WIDTH } from '../core/constants';
import type { Collider, InputFrame, Level, PieceDef, PieceRuntime, PlayerState, SimEvent, SolveResult, Tile, Vec, World } from '../core/types';
import { overlaps } from '../core/geometry';
import { TUNING } from '../motion/tuning';
import { cloneWorld, createWorld, stepWorld } from '../sim/world';
import { guide } from './guide';
import { record } from './record';

export interface SolveOptions {
  /** Give up after this many states. The same number always gives the same answer. */
  maxStates?: number;
  /** Give up after this many milliseconds. Handy for debug mode; the generator never uses it, because it must be repeatable. */
  maxMs?: number;
  /** Keep this many px away from hazards, so the proof does not rely on perfect play. */
  margin?: number;
  /** A run that worked before something changed. The search sets out from along it. */
  hint?: readonly InputFrame[];
}

/** Somewhere to get to instead of the goal, for building a route step by step. */
export interface Target {
  /** For the sense of direction. */
  tile: Tile;
  /** `on`: the id of the piece the player stands on or just bounced off. 0 = the base, -1 = in the air. */
  there(player: Readonly<PlayerState>, on: number): boolean;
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
/** How far things can be and still matter within one decision. */
const NEAR = 84, CELL = 32;

const frame = (dir: number, run: boolean, jump: boolean, down = false): InputFrame =>
  ({ left: dir < 0, right: dir > 0, up: false, down, jump, run });

const IDLE = frame(0, false, false);
const RELEASE = [frame(-1, true, false), frame(0, false, false), frame(1, true, false)];
const ON_GROUND = [
  frame(1, true, false), frame(-1, true, false), frame(1, false, false), frame(-1, false, false), frame(0, false, false),
  frame(1, true, true), frame(-1, true, true), frame(0, false, true), frame(1, false, true), frame(-1, false, true),
];
const DROP = frame(0, false, false, true);
const IN_AIR = [frame(1, true, false), frame(-1, true, false), frame(0, false, false), frame(1, false, false), frame(-1, false, false)];
const RISING = [...IN_AIR, frame(1, true, true), frame(-1, true, true), frame(0, false, true)];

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

/** Can the level be beaten? Tries it with the real physics. */
export function solve(level: Level, options: SolveOptions = {}): Solution {
  const { maxStates = 24000, maxMs = Infinity } = options, begun = performance.now();
  let explored = 0, closest: InputFrame[] = [];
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

/** Plays the inputs from the start. Where they go when they win (with `margin` px to spare), or null. */
export function replay(level: Level, inputs: readonly InputFrame[], margin = 0): SolveResult['path'] | null {
  const w = careful(createWorld(level), margin), path = [{ x: w.player.x, y: w.player.y }];
  for (const input of inputs) {
    stepWorld(w, input);
    path.push({ x: w.player.x, y: w.player.y });
    if (w.player.dead) return null;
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

/** A hazard with some room around it. */
const grow = (c: Collider, by: number): Collider =>
  c.kind === 'hazard' ? { ...c, x: c.x - by, w: c.w + 2 * by, y: c.y - Math.min(by, 2), h: c.h + 2 * Math.min(by, 2) } : c;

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
const isInert = (d: PieceDef) => !d.step && !d.onContact && !d.force;

/** Best-first search over short bursts of held keys. */
function search(level: Level, { maxStates = 24000, maxMs = Infinity, margin = 0, hint }: SolveOptions, shortcuts: boolean, fine: boolean,
  prefix: readonly InputFrame[] = [], target: Target | null = null): Solution {
  const begun = maxMs < Infinity ? performance.now() : 0;
  const first = createWorld(level), tapes = level.pieces.map(record);
  const busy = tapes.filter(t => t.moving).map(t => t.def.reach(t.piece)), timed: boolean[] = [];
  /** Is anything moving close enough for the moment to matter? Elsewhere one can just as well wait later. */
  const matters = (x: number, y: number): boolean => {
    if (!busy.length) return false;
    const col = Math.floor(x / 16), row = Math.floor(y / 16) + 8, here = { x: col * 16 - 44, y: (row - 8) * 16 - 44, w: 114, h: 118 };
    return timed[row * 40 + col] ??= busy.some(r => overlaps(r, here));
  };
  const base = first.base.map(c => grow(c, margin));
  const still = tapes.flatMap(t => (isInert(t.def) ? t.colliders(0).map(c => grow(c, margin)) : []));
  const fixed: Collider[] = [...base, ...still].map((c, part) => ({ ...c, part }));
  const lifts = tapes.flatMap(t => {
    const climb = t.def.force ? 4 : Math.max(0, ...t.footing.map(c => ((c.bounce ?? 0) ** 2) / (2 * TUNING.gravity * 16)));
    return climb > 3 || (t.def.role === 'gadget' && !isInert(t.def)) ? [{ area: t.def.reach(t.piece), climb: Math.max(3, climb) }] : [];
  });
  const compass = guide({
    goal: target?.tile ?? level.goal, fixed, lifts,
    footing: [...first.base, ...tapes.filter(t => !t.moving).flatMap(t => t.colliders(0))],
    movers: tapes.filter(t => t.moving && t.footing.length).map(t => (tick: number) => t.colliders(tick)),
    passing: tapes.filter(t => t.moving).flatMap(t => t.footing),
  });

  // Pieces that can never change become part of the ground, those that ignore the
  // player come from a recording, and only what is near gets checked.
  let look: ((x: number, y: number) => void) | null = null;
  let reacting = tapes, owners: number[] = [], tapedIds: number[] = [];
  if (shortcuts) {
    const across = Math.ceil(WIDTH / CELL), down = Math.ceil(HEIGHT / CELL);
    const inCell = (list: readonly Collider[], cell: number) => {
      const x = (cell % across) * CELL, y = Math.floor(cell / across) * CELL;
      return list.filter(c =>
        c.x < x + CELL + PLAYER_W + NEAR && c.x + c.w > x - NEAR && c.y < y + CELL + PLAYER_H + NEAR && c.y + c.h > y - NEAR);
    };
    const ground: Collider[][] = [];
    const taped = tapes.filter(t => t.independent && !isInert(t.def));
    reacting = tapes.filter(t => !t.independent);
    owners = [...base.map(() => 0), ...tapes.flatMap(t => (isInert(t.def) ? t.colliders(0).map(() => t.piece.id) : []))];
    tapedIds = taped.map(t => t.piece.id);
    first.pieces = first.pieces.filter((_, i) => !tapes[i]!.independent).map(rt => (margin ? { ...rt, def: grown(rt.def, margin) } : rt));

    let cell = 0;
    const all: Collider[][] = [], near: Collider[][][] = [];
    const now = (tick: number): Collider[] => {
      const list = all[tick] ??= taped.flatMap((t, i) => t.colliders(tick).map(c => ({ ...grow(c, margin), part: i * 1000 + c.part })));
      return (near[tick] ??= [])[cell] ??= inCell(list, cell);
    };
    if (taped.length) {
      const pushing = taped.filter(t => t.def.force).map(t => ({ tape: t, rt: { piece: t.piece, def: t.def, state: {} } as PieceRuntime }));
      const def = {
        step: (rt: PieceRuntime, _dt: number, world: World) => { rt.state.t = world.tick; },
        colliders: (rt: PieceRuntime) => now(rt.state.t as number),
        force: pushing.length ? (rt: PieceRuntime, player: World['player'], world: World) => {
          const sum = { x: 0, y: 0 };
          for (const { tape, rt: one } of pushing) {
            one.state = tape.state(rt.state.t as number);
            const f = tape.def.force!(one, player, world);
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

  const grid = fine ? 4 : 8, slot = fine ? 8 : 15, vStep = fine ? 45 : 90;
  const bucket = (w: World): number => {
    const p = w.player;
    let key = Math.round(p.x / grid) * 320 + Math.max(0, Math.min(319, Math.round(p.y / grid) + 80));
    key = key * 16 + Math.max(0, Math.min(15, Math.round(p.vx / vStep) + 7));
    key = key * 16 + Math.max(0, Math.min(15, Math.round(p.vy / 90) + 8));
    key = key * 4 + (p.grounded ? 2 : 0) + (p.jumping ? 1 : 0);
    key = key * 256 + (matters(p.x, p.y) ? Math.floor(w.tick / slot) & 255 : 0);
    // pieces the player has set off: compare them with how they would be if left alone
    let hash = 0;
    for (let i = 0; i < reacting.length; i++) {
      const now = w.pieces[i]!.state, then = reacting[i]!.state(w.tick);
      for (const k in now) if (now[k] !== then[k]) hash = (Math.imul(hash, 31) + coarse(now[k]!) + i * 7 + 1) & 0xfff;
    }
    return key * 4096 + hash;
  };

  /** Which piece holds the player up, seen through the shortcuts. */
  const standsOn = (w: World, events: readonly SimEvent[]): number => {
    const { grounded, groundPiece, groundPart } = w.player;
    if (grounded) return groundPiece === TAPE ? tapedIds[Math.floor(groundPart / 1000)]! : groundPiece === 0 ? owners[groundPart] ?? 0 : groundPiece;
    if (!events.some(e => e.type === 'bounce')) return -1;
    const feet = { x: w.player.x - 2, y: w.player.y, w: PLAYER_W + 4, h: PLAYER_H + 12 };
    return tapes.find(t => t.piece.id && overlaps(feet, t.def.reach(t.piece)))?.piece.id ?? -1;
  };
  const arrived = target
    ? (w: World, events: readonly SimEvent[]) => { const on = standsOn(w, events); return on >= 0 && target.there(w.player, on); }
    : (w: World) => w.player.finished;

  for (const input of prefix) {
    if (look) look(first.player.x, first.player.y);
    stepWorld(first, input);
  }
  if (first.player.dead || first.player.finished) return { solved: false, inputs: [], path: [], explored: 0, closest: [] };
  const heap = new Heap<Node>(), visited = new Set<number>([bucket(first)]);
  heap.push({ world: first, parent: null, input: IDLE, release: false, ticks: 0 }, GREED * compass.of(first.player, first.tick));
  let explored = 0, nearest = heap.first(), least = Infinity;
  if (hint?.length) {
    let last: Node = { world: first, parent: null, input: IDLE, release: false, ticks: 0 };
    for (let t = 0; t < hint.length; t += HOLD) {
      const w = cloneWorld(last.world), q = w.player, frames = hint.slice(t, t + HOLD);
      if (look) { look(q.x, q.y); w.base = first.base; }
      for (const input of frames) stepWorld(w, input);
      if (q.dead || q.finished) break;
      last = { world: w, parent: last, input: IDLE, frames, release: false, ticks: frames.length };
      visited.add(bucket(w));
      heap.push(last, w.tick + GREED * compass.of(q, w.tick));
    }
  }
  for (let node = heap.pop(); node; node = heap.pop()) {
    if (explored >= maxStates) break;
    if (maxMs < Infinity && (explored & 63) === 0 && performance.now() - begun > maxMs) break;
    const from = node.world, p = from.player;
    if (look) { look(p.x, p.y); from.base = first.base; }
    const canJump = p.grounded || p.coyote > 0;
    const options = canJump ? ON_GROUND : p.jumping ? RISING : IN_AIR;
    for (let i = p.grounded ? -1 : 0; i < options.length; i++) {
      const input = i < 0 ? DROP : options[i]!;
      const w = cloneWorld(from), q = w.player;
      const release = input.jump && canJump && q.jumpHeld;
      let ticks = 0;
      if (release) { stepWorld(w, RELEASE[(input.right ? 1 : 0) - (input.left ? 1 : 0) + 1]!); ticks++; }
      const wasGrounded = q.grounded && !input.jump;
      let done = false;
      while (ticks < HOLD && !q.dead && !q.finished) {
        const events = stepWorld(w, input);
        ticks++;
        if (!q.dead && arrived(w, events)) { done = true; break; }
        // decide again the moment the feet touch or leave something
        if (q.grounded !== wasGrounded) break;
      }
      explored++;
      if (done) return { solved: true, inputs: [...prefix, ...unwind({ world: w, parent: node, input, release, ticks })], path: [], explored, closest: [], end: { x: q.x, y: q.y } };
      if (q.dead || q.finished || w.tick > MAX_TICKS) continue;
      const key = bucket(w);
      if (visited.has(key)) continue;
      visited.add(key);
      const next = { world: w, parent: node, input, release, ticks }, left = compass.of(q, w.tick);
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

class Heap<T> {
  private items: T[] = [];
  private cost: number[] = [];
  push(item: T, cost: number): void {
    const { items, cost: c } = this;
    let i = items.length;
    items.push(item); c.push(cost);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (c[up]! <= cost) break;
      items[i] = items[up]!; c[i] = c[up]!;
      i = up;
    }
    items[i] = item; c[i] = cost;
  }
  first(): T | undefined { return this.items[0]; }
  pop(): T | undefined {
    const { items, cost: c } = this;
    const top = items[0], item = items.pop(), cost = c.pop();
    if (!items.length || item === undefined || cost === undefined) return top;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= items.length) break;
      if (k + 1 < items.length && c[k + 1]! < c[k]!) k++;
      if (c[k]! >= cost) break;
      items[i] = items[k]!; c[i] = c[k]!;
      i = k;
    }
    items[i] = item; c[i] = cost;
    return top;
  }
}
