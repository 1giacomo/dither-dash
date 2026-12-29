import { COLS, HEIGHT, PLAYER_H, PLAYER_W, STEP, TILE } from '../core/constants';
import { overlaps, playerRect } from '../core/geometry';
import type { Rng } from '../core/rng';
import type { InputFrame, Level, Piece, PieceDef, Rect, Vec, World } from '../core/types';
import { occupied, pieceDef } from '../pieces';
import { cloneWorld, createWorld, stepWorld } from '../sim/world';
import { squeeze, variant, type Board } from './board';
import type { Span } from './probe';
import { probe } from './probe';
import { proceed, type Target } from './solve';
import { kind, leads, type Theme } from './theme';

/**
 * Stunts: ways across that take several pieces working together, such as a
 * trampoline below and a black hole above a void too wide to jump.
 *
 * There are no recipes. The engine sends a few simple players off the edge,
 * puts a tool into their way, looks where that carries them, puts the next one
 * into the new way, and so on. The landing then goes where they get with all
 * the tools, and where nobody gets as soon as one of them is missing.
 */
export interface Stunt {
  /** Where one lands. Without a piece it is ground that was there already. */
  landing: Piece | null;
  spans: Span[];
  tools: Piece[];
  /** The way there from the start of the level, played with the real physics, and where on the landing it ends. */
  inputs: InputFrame[];
  x: number;
}

/** Where a flight comes down past the top of a row of tiles: the left edge of the player. */
interface Flight {
  downs: { row: number; x: number }[]; best: number; path: (Vec & { falling: boolean })[]; inputs: InputFrame[];
  /** Moments to set out from again when only something further on has changed. */
  marks: Mark[];
}
interface Mark { world: World; air: number; held: number; before: number; best: number; downs: number; path: number; inputs: number }
type Field = (x: number, y: number) => number;

// ── Tools ─────────────────────────────────────────────────────────────────

/** A tool somewhere on this flight. It may well not fit. */
function onto(flight: Flight, def: PieceDef, rng: Rng, difficulty: number, way: 1 | -1): Piece | null {
  const piece = variant(def, rng, difficulty);
  // what throws or leads somewhere does so in the direction of travel
  for (const key of ['dir', 'dx']) if (piece.params[key]) piece.params[key] = Math.abs(piece.params[key]!) * way;
  const bouncy = kind(def).bounce, points = flight.path.filter(p => p.falling || !bouncy);
  if (!points.length) return null;
  const at = rng.pick(points.slice(Math.floor(points.length * 0.25)));
  if (bouncy) {
    piece.col = Math.round((at.x + PLAYER_W / 2) / TILE - piece.cols / 2);
    piece.row = Math.floor((at.y + PLAYER_H) / TILE) + 1;
    return piece;
  }
  // some spot of the area it works in goes where the player comes by
  const area = def.force ? def.reach(piece) : occupied(piece)[0]!, u = rng.range(0.15, 0.85), v = rng.range(0.15, 0.85);
  piece.col += Math.round((at.x + PLAYER_W / 2 - area.x - u * area.w) / TILE);
  piece.row += Math.round((at.y + PLAYER_H / 2 - area.y - v * area.h) / TILE);
  return piece;
}

// ── Simple players ────────────────────────────────────────────────────────

/** Runs to the edge, jumps there or not at all, and does one simple thing in the air. */
interface Plan { early: number; hold: number; air: 'on' | 'late' | 'coast' }
const PLANS: readonly Plan[] = [0, 7, 20].flatMap(early => [24, 9].flatMap(hold => (['on', 'late', 'coast'] as const).map(air => ({ early, hold, air }))))
  .concat((['on', 'coast'] as const).map(air => ({ early: -1, hold: 0, air })));
const LONGEST = 260;
const STILL: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };

const add = (world: World, pieces: readonly Piece[]): World => {
  const w = cloneWorld(world);
  for (const piece of pieces) { const def = pieceDef(piece.type); w.pieces.push({ piece, def, state: def.create(piece) }); }
  return w;
};
/** For finding out when a flight first comes near everything a tool does. −1: never. */
function touching(tool: Piece): (f: Flight) => number {
  const area = [pieceDef(tool.type).reach(tool), ...occupied(tool)].map(r => ({ x: r.x - 8, y: r.y - 8, w: r.w + 16, h: r.h + 16 }));
  return f => f.path.findIndex(p => area.some(r => overlaps(r, { x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H })));
}

/** Ticks between two moments to set out from again. */
const EVERY = 12;

/** One of them on the way. Nothing when they never leave the ground. `known`: the same way without the last tool, and how much of it is still right. */
function fly(world: World, from: Span, way: 1 | -1, plan: Plan, tools: readonly Piece[], field: Field, known?: { flight: Flight; until: number }): Flight | null {
  const mark = known?.flight.marks.filter(m => m.path <= known.until).pop(), w = mark ? later(mark.world, tools[tools.length - 1]!) : cloneWorld(world);
  const p = w.player, edge = way > 0 ? from.x1 : from.x0;
  // touching these while pressing jump may do something
  const triggers: Rect[] = tools.filter(t => !kind(pieceDef(t.type)).bounce).map(t => pieceDef(t.type).reach(t)).filter(r => r.w <= 4 * TILE && r.h <= 4 * TILE);
  const old = mark && known!.flight, out: Flight = old
    ? { downs: old.downs.slice(0, mark.downs), best: mark.best, path: old.path.slice(0, mark.path), inputs: old.inputs.slice(0, mark.inputs), marks: old.marks.filter(m => m.path < mark.path) }
    : { downs: [], best: Infinity, path: [], inputs: [], marks: [] };
  let { air, held, before } = mark ?? { air: -1, held: 0, before: p.y + PLAYER_H };
  for (let t = out.inputs.length; t < LONGEST; t++) {
    if (air >= 0 && air % EVERY === 0) out.marks.push({ world: cloneWorld(w), air, held, before, best: out.best, downs: out.downs.length, path: out.path.length, inputs: t });
    if (air < 0 && plan.early >= 0 && p.grounded && (way > 0 ? p.x >= edge - plan.early : p.x <= edge + plan.early)) air = 0;
    else if (air < 0 && !p.grounded && t > 3) air = 0;
    const steer = air < 0 || plan.air === 'on' || (plan.air === 'late' ? air > 18 : air < 26);
    const press = air >= 0 && held < plan.hold;
    if (press) held++;
    const again = !press && air > 12 && p.vy > 0 && !p.jumpHeld && triggers.some(r => overlaps(r, playerRect(p)));
    const input: InputFrame = { left: steer && way < 0, right: steer && way > 0, up: false, down: false, run: true, jump: press || again };
    out.inputs.push(input);
    const events = stepWorld(w, input);
    if (p.dead || p.finished || p.y > HEIGHT) break;
    if (air < 0) continue;
    air++;
    const feet = p.y + PLAYER_H, falling = feet > before, bounced = events.some(e => e.type === 'bounce');
    if (falling && !bounced && Math.abs(feet - before) < 2 * TILE) {
      for (let row = Math.ceil(before / TILE); row * TILE < feet; row++) out.downs.push({ row, x: p.x });
    }
    if (p.grounded && air > 6 && !bounced) {
      out.downs.push({ row: Math.round(feet / TILE), x: p.x });
      break;
    }
    out.path.push({ x: p.x, y: p.y, falling });
    if (falling) out.best = Math.min(out.best, field(p.x, p.y));
    before = feet;
  }
  return out.path.length > 8 ? out : null;
}

/** That moment with one more tool, which has been running since the level began. */
function later(world: World, tool: Piece): World {
  const w = cloneWorld(world), def = pieceDef(tool.type), rt = { piece: tool, def, state: def.create(tool) }, { time, tick } = w;
  if (def.step) for (w.tick = 1; w.tick <= tick; w.tick++) { w.time = w.tick * STEP; def.step(rt, STEP, w); }
  w.time = time;
  w.tick = tick;
  w.pieces.push(rt);
  return w;
}

// ── Putting one together ──────────────────────────────────────────────────

export interface StuntOptions {
  board: Board; theme: Theme; rng: Rng; difficulty: number;
  /** Ticks to where the route is heading, from anywhere. */
  field: Field;
  /** What brought the player to where the stunt begins. */
  inputs: readonly InputFrame[];
  from: Span;
  /** Ground that is there already and would do as a landing. */
  ground: readonly Span[];
  /** px above which nothing should be. */
  ceiling: number;
  /** For the proof: px to stay away from hazards, and wall jumps or not. */
  margin: number; walls: boolean;
  /** Stay in here. Left out: anywhere. */
  where?: (x: number, y: number) => boolean;
}

/** px beyond the best simple player: a clever one gets a little further. */
const BEYOND = 30;
/** px of ground used to get up to speed. */
const RUN_UP = 56;
/** How many of the simple players try a new tool first. */
const LEAD = 3;
/** Ticks per tile, as in the guide. */
const PER_TILE = 6.4;
/** Ticks a tool is worth less or more than how far it gets one. Doors always get furthest, pulls and winds are the most fun to fly through. */
const liking = (def: PieceDef): number => (leads(def) ? 5 : def.force && kind(def).reaching ? -8 : 0) * PER_TILE;
/** How often a single tool will do. */
const ALONE = 0.12;
/** States for doing it, and for trying to do it with a tool less. */
const DO_IT = 1100, CHEAT = 700;

/** The world as it is when the player has got this far. */
function worldAfter(level: Level, inputs: readonly InputFrame[]): World {
  const w = createWorld(level);
  for (const input of inputs) stepWorld(w, input);
  // at the very start the feet have not touched the ground yet
  for (let t = 0; t < 4 && !w.player.grounded; t++) stepWorld(w, STILL);
  return w;
}

/** Walks to where the run-up begins and stops there. The keys for it, or null when that does not work out. */
function runUp(w: World, x: number): InputFrame[] | null {
  const out: InputFrame[] = [], p = w.player;
  for (let t = 0; t < 150; t++) {
    const off = x - p.x, far = Math.abs(off) > 5;
    if (!far && Math.abs(p.vx) < 12) return out;
    const input = { ...STILL, left: far && off < 0, right: far && off > 0, run: Math.abs(off) > 40 };
    out.push(input);
    stepWorld(w, input);
    if (p.dead || p.finished || !p.grounded) return null;
  }
  return null;
}

/** For `proceed`: this piece, or this stretch of ground. */
export function landOn(s: Span, piece: Piece | null | undefined): Target {
  return {
    tile: { col: Math.max(0, Math.min(COLS - 1, Math.floor((s.x0 + s.x1 + PLAYER_W) / 2 / TILE))), row: Math.ceil(s.y / TILE) - 1 },
    there: (p, on) => (piece ? on === piece.id : on === 0 && Math.abs(p.y + PLAYER_H - s.y) < 1 && p.x >= s.x0 - 1 && p.x <= s.x1 + 1),
  };
}

/** Makes up one stunt, or finds that this time nothing came of it. Leaves the board as it was. */
export function invent(o: StuntOptions): Stunt | null {
  const { board, theme, rng, difficulty, field, from } = o, { level } = board;
  if (!theme.tools.length || from.bounce) return null;
  const world = worldAfter(level, o.inputs);
  if (world.player.dead || world.player.finished || !world.player.grounded) return null;
  const here = field(world.player.x, world.player.y);
  const way: 1 | -1 = field(from.x1 + 3 * TILE, from.y - PLAYER_H) <= field(from.x0 - 3 * TILE, from.y - PLAYER_H) ? 1 : -1;
  const lead = runUp(world, way > 0 ? Math.max(from.x0, from.x1 - RUN_UP) : Math.min(from.x1, from.x0 + RUN_UP));
  if (!lead) return null;
  const flights = (tools: readonly Piece[]) => { const w = add(world, tools); return PLANS.map(plan => fly(w, from, way, plan, tools, field)); };
  const bare = flights([]);
  if (!bare.some(Boolean)) return null;

  const many = difficulty < 0.25 ? 2 : rng.chance(0.15 + 0.35 * difficulty) ? 3 : 2;
  const tools: Piece[] = [], size = board.pieces.length;
  const withTools = <T>(list: readonly Piece[], what: () => T): T => {
    for (const t of list) board.add(t);
    const result = what();
    board.pieces.length = size;
    return result;
  };
  const best = (list: readonly (Flight | null)[]) => Math.min(...list.map(f => f?.best ?? Infinity));
  let now = bare, reached = best(bare);
  for (let n = 0; n < many; n++) {
    let pick: { piece: Piece; now: (Flight | null)[]; score: number; rest(): void } | null = null;
    // the flights that got furthest are the ones worth carrying on
    const order = PLANS.map((_, k) => k).filter(k => now[k]).sort((a, b) => now[a]!.best - now[b]!.best), first = order.slice(0, 6);
    for (let i = 0, seen = 0; i < 60 && seen < 14; i++) {
      const def = rng.pick(theme.tools);
      if (tools.filter(t => t.type === def.type).length > (n > 1 ? 1 : 0)) continue;
      const piece = onto(now[rng.pick(first)]!, def, rng, difficulty, way);
      if (!piece || !withTools(tools, () => squeeze(board, piece))) continue;
      piece.id = 9000 + n;
      seen++;
      // whoever never comes near it flies as before, and the leaders show whether it is worth trying the rest
      const all = [...tools, piece], w = add(world, all), touch = touching(piece);
      const near = order.flatMap(k => { const until = touch(now[k]!); return until < 0 ? [] : [{ k, until }]; });
      const next = now.slice(), refly = ({ k, until }: { k: number; until: number }) => next[k] = fly(w, from, way, PLANS[k]!, all, field, { flight: now[k]!, until });
      near.slice(0, LEAD).forEach(refly);
      const far = best(next), score = far - (tools.some(t => t.type === def.type) ? 0 : 2 * PER_TILE) + liking(def);
      if (far < reached - 1.2 * PER_TILE && (!pick || score < pick.score)) pick = { piece, now: next, score, rest: () => near.slice(LEAD).forEach(refly) };
    }
    if (!pick) break;
    tools.push(pick.piece);
    pick.rest();
    now = pick.now;
    reached = best(now);
  }
  // one is enough only when it is a door to the other side, and then not too often: several are more fun
  if (tools.length < (rng.chance(ALONE) ? 1 : 2) || (tools.length < 2 && !leads(pieceDef(tools[0]!.type))) || here - reached < 4 * PER_TILE) return null;

  // everywhere one gets to with a tool less, by rows: the furthest
  const less = new Map<number, number>();
  const missing = tools.map(t => {
    // whoever never came near it does not miss it
    const others = tools.filter(o => o !== t), w = add(world, others), touch = touching(t);
    return now.map((f, k) => (f && touch(f) < 0 ? f : fly(w, from, way, PLANS[k]!, others, field)));
  });
  for (const some of [bare, ...missing]) {
    for (const f of some) for (const { row, x } of f?.downs ?? []) less.set(row, Math.max(less.get(row) ?? -Infinity, x * way));
  }
  /** Nobody gets here without all of the tools. */
  const beyond = (row: number, near: number): boolean =>
    [row - 1, row, row + 1].every(r => (less.get(r) ?? -Infinity) + BEYOND < near * way);
  const downs = now.map(f => f?.downs ?? []);

  const options: { landing: Piece | null; spans: Span[]; score: number; hint: InputFrame[] }[] = [];
  const offer = (landing: Piece | null, spans: Span[]) => {
    const s = spans[0]!, row = Math.round(s.y / TILE);
    const those = now.filter(f => f?.downs.some(p => p.row === row && p.x >= s.x0 && p.x <= s.x1)), sure = those.length;
    const gain = (here - Math.min(field(s.x0, s.y - PLAYER_H), field(s.x1, s.y - PLAYER_H))) / PER_TILE;
    if (!sure || gain < 3 || !beyond(row, way > 0 ? s.x0 : s.x1)) return;
    options.push({ landing, spans, score: gain + Math.min(sure, 5) + (landing ? 0 : 3) + rng.range(0, 2), hint: [...lead, ...those[0]!.inputs] });
  };
  for (const s of o.ground) if (s.y >= o.ceiling) offer(null, [s]);
  const supports = theme.plain.length ? theme.plain : theme.special;
  const spots = downs.flat().filter(d => d.row * TILE >= o.ceiling && d.row <= 15 && beyond(d.row, d.x));
  if (supports.length) for (let i = 0; i < 16 && spots.length; i++) {
    const { row, x } = rng.pick(spots), piece = variant(rng.pick(supports), rng, Math.min(difficulty, 0.5));
    piece.row = row;
    piece.col = Math.round((x + PLAYER_W / 2) / TILE - piece.cols / 2) + rng.int(-1, 1);
    if (!withTools(tools, () => board.fits(piece))) continue;
    const spans = probe(piece).spans.filter(s => s.y === piece.row * TILE);
    if (spans.length) offer(piece, spans);
  }
  options.sort((a, b) => b.score - a.score);

  // now the real thing: a clever player has to manage, and must not manage with a tool less
  let tries = 0, cheated = -Infinity;
  for (const { landing, spans, hint } of options) {
    const s = spans[0]!, edge = (way > 0 ? s.x0 : s.x1) * way;
    if (edge < cheated + TILE) continue;
    if (++tries > 3) break;
    const pieces = landing ? [landing, ...tools] : tools;
    const run = withTools(pieces, () => proceed(level, o.inputs, landOn(s, landing), { maxStates: DO_IT, margin: o.margin, walls: o.walls, hint, ...(o.where ? { where: o.where } : {}) }));
    if (!run.solved) continue;
    if (tools.some(t => withTools(pieces.filter(p => p !== t), () => proceed(level, o.inputs, landOn(s, landing), { maxStates: CHEAT, walls: o.walls })).solved)) { cheated = edge; continue; }
    return { landing, spans, tools, inputs: run.inputs, x: run.end?.x ?? s.x0 };
  }
  return null;
}
