/** Players for the tests, who play many rounds in a row the way the game does. */
import type { InputFrame, Level } from '../core/types';
import { createWorld, stepWorld } from '../sim/world';
import type { Way } from './block';
import { evolve } from './evolve';
import { Habits } from './habits';
import { overhead } from './over';
import { isPower } from './powers';
import { proceed, solve } from './solve';
import { pack } from './tape';

/** How somebody gets through a level. Null when they don't. */
export type Player = (level: Level) => InputFrame[] | null;

/** Takes the first power-up there is, and then goes for the goal. */
export const taker: Player = level => {
  for (const p of level.pieces.filter(isPower)) {
    const got = proceed(level, [], { tile: { col: p.col, row: p.row }, inAir: true, there: q => q.power > 0 }, { maxStates: 1500 });
    const on = got.solved && proceed(level, got.inputs, null, { maxStates: 4000 });
    if (on && on.solved) return on.inputs;
  }
  return anyway(level);
};
/** Stays above everything as long as they can: the higher, the better. */
export const flyer: Player = level => {
  for (const [slack, away] of [[2, 2], [2, 0], [24, 1], [48, 1]] as const) {
    const s = solve({ ...level, proof: undefined }, { where: overhead(level, slack, away), maxStates: 2500 });
    if (s.solved) return s.inputs;
  }
  return anyway(level);
};
/** Any way there is. */
export const anyway: Player = level => { const s = solve(level); return s.solved ? s.inputs : null; };

/** What the game remembers about a run. The same as `Game.way`. */
export function wayOf(level: Level, inputs: readonly InputFrame[]): Way {
  const w = createWorld(level), path = [], used = new Set<number>();
  for (const input of inputs) {
    stepWorld(w, input);
    const { x, y, grounded, groundPiece } = w.player;
    path.push({ x, y });
    if (grounded && groundPiece) used.add(groundPiece);
  }
  return { path, used: [...used], keys: pack(inputs) };
}

export interface Round { level: Level; way: Way | null; why: string | null; /** ms that building the next one took. */ ms: number }

/** Wins one scenario again and again. Every round is the level as it was played, and how. `clock`: ms, for measuring. `habits`: what the engine knows about the player already. */
export function play(level: Level, player: Player, rounds: number, seed: number, clock = () => performance.now(), habits = new Habits()): Round[] {
  const out: Round[] = [];
  for (let i = 0; i < rounds; i++) {
    const inputs = player(level), way = inputs && wayOf(level, inputs), why = way && habits.won(way, level), begun = clock();
    const next = evolve(level, 'harder', seed * 100 + i, { difficulty: Math.min(1, level.difficulty + 0.06), ...(way ? { went: way } : {}), ...(why ? { close: way, sky: why === 'over' } : {}) });
    out.push({ level, way, why, ms: clock() - begun });
    level = next;
  }
  return out;
}
