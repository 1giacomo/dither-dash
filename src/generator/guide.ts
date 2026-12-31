import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../core/constants';
import type { Collider, PlayerState, Rect, Tile } from '../core/types';
import { TUNING } from '../motion/tuning';
import { Heap } from './heap';
import { canClimb } from './walls';

/** Rows above the screen that still count: a jump may leave the picture. */
const ABOVE = 4;
const W = COLS, H = ROWS + ABOVE, CELLS = W * H;
const at = (col: number, row: number) => (row + ABOVE) * W + col;

/** Rough ticks per tile: running, rising in a jump, falling. */
const SIDE = 6.4, UP = 6.8, DOWN = 3.6;
/** Rows a jump can climb. */
const CLIMB = 3.4;
/** Extra ticks for rising where no jump gets to. Not infinite: there may be things nobody thought of. */
const NO_FOOTING = 120;
/** Walls: rows below the footing they are worth, and extra ticks per row climbed. */
const HOLD_ON = 1.4, CLIMBING = 8;
/** Extra ticks for falling with nothing to land on. */
const DOOMED = 260;
const FAR = 2000;

export interface GuideInput {
  goal: Tile;
  /** What never moves. */
  fixed: readonly Collider[];
  /** Everything one can stand on that stays where it is. */
  footing: readonly Collider[];
  /** Things to stand on that move: where they are at a given tick. */
  movers?: readonly ((tick: number) => readonly Collider[])[];
  /** Every place those come by, at one time or another. */
  passing?: readonly Collider[];
  /** Areas that lift the player: trampolines, fans and whatever else pushes. `climb` in rows. */
  lifts?: readonly { area: Rect; climb: number }[];
  /** False: pretend there is something to jump from everywhere. */
  needsFooting?: boolean;
  /** Extra ticks per tile with nothing to come down on anywhere near. Left out: none. */
  gaps?: number;
  /** Everywhere else is out of bounds. Takes the top-left corner of the player. */
  where?: (x: number, y: number) => boolean;
}

export interface Guide {
  /** Ticks from here to the goal, ignoring speed. */
  from(x: number, y: number): number;
  /** The same, but knows where a player who is in the air at this tick can still land. */
  of(p: Readonly<PlayerState>, tick: number): number;
}

/**
 * A rough estimate, for every tile, of how many ticks it takes from there to
 * the goal. It knows walls and that you can only climb near something to jump
 * from. It only steers the search, so it is allowed to be wrong.
 */
export function guide({ goal, fixed, footing: resting, movers = [], passing = [], lifts = [], needsFooting = true, gaps = 0, where }: GuideInput): Guide {
  const wall = new Uint8Array(CELLS), hurt = new Uint8Array(CELLS), stand = new Uint8Array(CELLS);
  const mark = (into: Uint8Array, r: Rect, inset: number) => {
    const c0 = Math.max(0, Math.ceil((r.x - TILE + inset) / TILE)), c1 = Math.min(COLS - 1, Math.floor((r.x + r.w - inset) / TILE));
    const r0 = Math.max(-ABOVE, Math.ceil((r.y - TILE + inset) / TILE)), r1 = Math.min(ROWS - 1, Math.floor((r.y + r.h - inset) / TILE));
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) into[at(col, row)] = 1;
  };
  for (const c of fixed) {
    if (c.kind === 'solid') mark(wall, c, 9);
    if (c.kind === 'hazard') mark(hurt, c, 5);
  }
  const tread = (list: readonly Collider[]) => {
    for (const c of list) {
      if (c.kind === 'hazard') continue;
      const row = Math.ceil(c.y / TILE) - 1;
      if (row < -ABOVE || row >= ROWS) continue;
      const c0 = Math.max(0, Math.floor((c.x - PLAYER_W + 2) / TILE)), c1 = Math.min(COLS - 1, Math.floor((c.x + c.w + PLAYER_W - 2) / TILE));
      for (let col = c0; col <= c1; col++) if (!wall[at(col, row)]) stand[at(col, row)] = 1;
    }
  };
  tread(resting);
  const steady = stand.slice();
  tread(passing);

  // next to a wall one can hang on and jump off
  const hold = new Uint8Array(CELLS);
  if (canClimb) for (let row = -ABOVE; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (!wall[at(col, row)] && ((col > 0 && wall[at(col - 1, row)]) || (col < COLS - 1 && wall[at(col + 1, row)]))) hold[at(col, row)] = 1;
  }

  // how far below the nearest footing is: straight down first, then a few columns to each side
  const below = new Float32Array(CELLS).fill(99), footing = new Float32Array(CELLS).fill(99);
  if (needsFooting) {
    for (let i = CELLS - 1; i >= 0; i--) {
      const further = i + W < CELLS ? below[i + W]! + 1 : 99;
      below[i] = stand[i] ? 0 : Math.min(further, hold[i] ? HOLD_ON : 99);
    }
    for (let i = 0; i < CELLS; i++) {
      const col = i % W;
      let best = 99;
      for (let c = Math.max(0, col - 3); c <= Math.min(W - 1, col + 3); c++) {
        best = Math.min(best, below[i - col + c]! + Math.max(0, Math.abs(c - col) - 1) * 0.4);
      }
      footing[i] = best;
    }
  }
  for (const { area, climb } of lifts) {
    const c0 = Math.max(0, Math.floor(area.x / TILE) - 2), c1 = Math.min(COLS - 1, Math.floor((area.x + area.w) / TILE) + 2);
    const low = Math.min(ROWS - 1, Math.floor((area.y + area.h) / TILE)), high = Math.max(-ABOVE, Math.floor(area.y / TILE - climb));
    for (let row = high; row <= low; row++) for (let col = c0; col <= c1; col++) footing[at(col, row)] = Math.min(footing[at(col, row)]!, 2);
  }

  const shut = new Uint8Array(CELLS);
  if (where) for (let i = 0; i < CELLS; i++) shut[i] = where((i % W) * TILE + 3, (Math.floor(i / W) - ABOVE) * TILE + 2) ? 0 : 1;

  // Dijkstra backwards from the goal
  const field = new Float32Array(CELLS).fill(FAR), done = new Uint8Array(CELLS);
  const open = new Heap<number>();
  for (const i of [at(goal.col, goal.row), at(goal.col, goal.row - 1)]) { field[i] = 0; open.push(i, 0); }
  for (let v = open.pop(); v !== undefined; v = open.pop()) {
    if (done[v]) continue;
    done[v] = 1;
    const vc = v % W;
    const up = UP + (!needsFooting ? 0 : footing[v]! > CLIMB ? NO_FOOTING : hold[v] ? CLIMBING : 0);
    for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) {
      const u = v + dr * W + dc;
      if ((!dc && !dr) || vc + dc < 0 || vc + dc >= W || u < 0 || u >= CELLS || done[u] || wall[u] || shut[u]) continue;
      if (dc && dr && (wall[v + dc] || wall[v + dr * W])) continue;
      const vertical = dr > 0 ? up : dr < 0 ? DOWN : 0;
      const cost = Math.max(dc ? SIDE : 0, vertical) + (dc && dr ? 1.5 : 0) + (hurt[v] ? 14 : 0) + (gaps && footing[v]! > 90 ? gaps : 0);
      if (field[v]! + cost < field[u]!) { field[u] = field[v]! + cost; open.push(u, field[u]!); }
    }
  }

  const from = (x: number, y: number): number => {
    const cx = (x + PLAYER_W / 2) / TILE - 0.5, cy = (y + PLAYER_H / 2) / TILE - 0.5;
    const col = Math.round(cx), row = Math.round(cy);
    let best = FAR;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const c = col + dc, r = Math.max(-ABOVE, row + dr);
      if (c < 0 || c >= COLS || r >= ROWS) continue;
      const ddx = Math.abs(cx - c) * SIDE, ddy = r < cy ? (cy - r) * UP : (r - cy) * DOWN;
      const v = field[at(c, r)]! + Math.max(ddx, ddy);
      if (v < best) best = v;
    }
    return best;
  };

  // places to come down on, row by row, and the goal itself
  steady[at(goal.col, goal.row)] = steady[at(goal.col, Math.max(-ABOVE, goal.row - 1))] = 1;
  if (canClimb) for (let i = 0; i < steady.length; i++) if (hold[i]) steady[i] = 1;
  const lands: number[][] = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLS }, (_, col) => col).filter(col => steady[at(col, row)] && field[at(col, row)]! < FAR));
  const up = TUNING.gravity, down = TUNING.gravity * TUNING.fallGravity, max = TUNING.maxFall, toMax = max / down;

  const of = (p: Readonly<PlayerState>, tick: number): number => {
    if (p.grounded) return from(p.x, p.y);
    const speed = Math.max(TUNING.run, Math.abs(p.vx)), feet = p.y + PLAYER_H, cx = p.x + PLAYER_W / 2;
    // to the top of the arc, then down
    const rise = p.vy < 0 ? -p.vy / up : 0, top = feet - (rise * rise * up) / 2, v0 = Math.max(0, p.vy), high = rise ? top : feet;
    const until = Math.max(0, toMax - v0 / down), before = v0 * until + (down * until * until) / 2;
    /** Seconds until the feet are this far down, starting at v0 and never faster than the limit. */
    const landing = (y: number): number => {
      const drop = Math.max(0, y - high);
      return rise + (drop <= before ? (Math.sqrt(v0 * v0 + 2 * down * drop) - v0) / down : until + (drop - before) / max);
    };
    let best = FAR;
    for (let row = Math.max(0, Math.ceil(high / TILE - 0.3) - 1); row < ROWS; row++) {
      const list = lands[row]!;
      if (!list.length) continue;
      const t = landing((row + 1) * TILE), wide = speed * t + TILE / 2 + PLAYER_W - 2;
      for (const col of list) {
        const away = Math.abs(col * TILE + TILE / 2 - cx);
        if (away <= wide) best = Math.min(best, Math.max(t * 60, (away / speed) * 60) + field[at(col, row)]!);
      }
    }
    for (const mover of movers) {
      const now = mover(tick);
      for (let i = 0; i < now.length; i++) {
        if (now[i]!.kind === 'hazard' || now[i]!.y < high - 24) continue;
        // where will it be by the time the player is that far down?
        const t = landing(now[i]!.y), c = mover(tick + Math.round(t * 60))[i];
        if (!c || c.kind === 'hazard') continue;
        const away = Math.max(0, c.x - cx - PLAYER_W / 2, cx - PLAYER_W / 2 - c.x - c.w);
        if (away > speed * t + 4) continue;
        best = Math.min(best, Math.max(t, away / speed) * 60 + from(Math.max(c.x, Math.min(c.x + c.w - PLAYER_W, p.x)), c.y - PLAYER_H));
      }
    }
    return best < FAR ? best : Math.min(FAR, from(p.x, p.y) + DOOMED);
  };
  return { from, of };
}
