import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { overlaps } from '../core/geometry';
import type { Collider, Piece, Rect, World } from '../core/types';
import { pieceDef } from '../pieces';
import { inTheCold } from '../pieces/powers/ice';
import { createPlayer, stepPieces } from '../sim/world';

/** A place to stand: every x the left edge of the player's box can have there. */
export interface Span {
  x0: number; x1: number;
  /** Where the feet are. */
  y: number;
  /** Launch speed when landing here. 0 = normal ground. */
  bounce: number;
  /** The piece it belongs to, standing still at that moment. Empty for the base. */
  held: readonly Collider[];
}

/** What a piece is while everything is frozen at one moment: all of it, and what usually kills. All of it holds the player up. */
export interface Moment { all: readonly Collider[]; ice: readonly Collider[] }

/** What a piece does, found out by trying it instead of knowing it. */
export interface Profile {
  /** Where one can stand on it, at several moments when it moves. */
  spans: Span[];
  /** Never changes, whatever happens: safe to attach things to. */
  inert: boolean;
  bounce: number;
  /** Everything deadly about it, at all moments. */
  hazards: Rect[];
  /** The moments at which freezing it makes something solid that was deadly. */
  cold: readonly Moment[];
  /** Its colliders at the very start. */
  rest: readonly Collider[];
}

/** How long a piece is watched, and how often. */
const WATCH = 360, EVERY = 12;
const cache = new Map<string, Profile>();

/** Watches the piece alone, away from every edge, and moves the result to where it stands. */
export function probe(piece: Piece): Profile {
  const key = `${piece.type}|${piece.cols}|${piece.rows}|${piece.rot}|${JSON.stringify(piece.params)}`;
  let found = cache.get(key);
  if (!found) {
    if (cache.size > 4000) cache.clear();
    cache.set(key, found = watch({ ...piece, id: 1, col: 12, row: 8 }));
  }
  return new Moved(found, (piece.col - 12) * TILE, (piece.row - 8) * TILE);
}

/** The result somewhere else. Copies only what is asked for: turning things have a lot of moments. */
class Moved implements Profile {
  readonly inert: boolean;
  readonly bounce: number;
  constructor(private readonly of: Profile, private readonly dx: number, private readonly dy: number) {
    this.inert = of.inert; this.bounce = of.bounce;
  }
  private move = <R extends { x: number; y: number }>(r: R): R => ({ ...r, x: r.x + this.dx, y: r.y + this.dy });
  get rest(): readonly Collider[] { return this.of.rest.map(this.move); }
  get hazards(): Rect[] { return this.of.hazards.map(this.move); }
  get cold(): Moment[] { return this.of.cold.map(({ all, ice }) => ({ all: all.map(this.move), ice: ice.map(this.move) })); }
  get spans(): Span[] {
    const { dx, dy, move } = this;
    return this.of.spans.map(s => ({ x0: s.x0 + dx, x1: s.x1 + dx, y: s.y + dy, bounce: s.bounce, get held() { return s.held.map(move); } }));
  }
}

function watch(piece: Piece): Profile {
  const def = pieceDef(piece.type), rt = { piece, def, state: def.create(piece) };
  const player = { ...createPlayer({ x: -9999, y: -9999 }), dead: true };
  const at = { col: 0, row: 0 };
  const world: World = {
    level: { mapId: '', seed: 0, difficulty: 0, start: at, goal: at, pieces: [piece] },
    time: 0, tick: 0, player, pieces: [rt], base: [], god: false,
  };
  const rest = def.colliders(rt).map(c => ({ ...c }));
  const out: Profile = { spans: [], inert: !def.step && !def.onContact && !def.force, bounce: 0, hazards: [], cold: [], rest };
  const known = new Set<string>(), cold: Moment[] = [];
  out.cold = cold;
  for (let t = 0; t <= (def.step ? WATCH : 0); t += EVERY) {
    if (t) for (let i = 0; i < EVERY; i++) stepPieces(world);
    const now = def.colliders(rt).map(c => ({ ...c, vx: 0, vy: 0 }));
    const look = now.map(c => `${c.kind[0]}${Math.round(c.x / 4)},${Math.round(c.y / 4)},${Math.round(c.w)}`).join(';');
    if (known.has(look)) continue;
    known.add(look);
    out.spans.push(...spansOf(now).map(s => ({ ...s, held: now })));
    out.hazards.push(...now.filter(c => c.kind === 'hazard'));
    const ice = inTheCold(now.filter(c => c.kind === 'hazard'));
    if (ice.length) cold.push({ all: inTheCold(now), ice });
  }
  out.bounce = Math.max(0, ...out.spans.map(s => s.bounce));
  return out;
}

/** Every place to stand on these colliders without touching the deadly ones. */
export function spansOf(colliders: readonly Collider[]): Span[] {
  const out: Span[] = [];
  for (const c of colliders) {
    if (c.kind === 'hazard') continue;
    // at least 3 px of the feet on it
    let free: [number, number][] = [[c.x - PLAYER_W + 3, c.x + c.w - 3]];
    const body = { x: c.x - PLAYER_W, y: c.y - PLAYER_H, w: c.w + 2 * PLAYER_W, h: PLAYER_H };
    for (const o of colliders) {
      if (o === c || o.kind === 'oneway' || !overlaps(body, o)) continue;
      const from = o.x - PLAYER_W, to = o.x + o.w;
      free = free.flatMap(([a, b]): [number, number][] =>
        to <= a || from >= b ? [[a, b]] : [...(from > a ? [[a, from] as [number, number]] : []), ...(to < b ? [[to, b] as [number, number]] : [])]);
    }
    for (const [x0, x1] of free) if (x1 - x0 >= 4) out.push({ x0, x1, y: c.y, bounce: c.bounce ?? 0, held: [] });
  }
  // neighbouring boxes at the same height are one place
  out.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  for (let i = out.length - 1; i > 0; i--) {
    const a = out[i - 1]!, b = out[i]!;
    if (a.y === b.y && a.bounce === b.bounce && b.x0 <= a.x1 + 1) {
      out.splice(i - 1, 2, { ...a, x1: Math.max(a.x1, b.x1) });
    }
  }
  return out;
}
