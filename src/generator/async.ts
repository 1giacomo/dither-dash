import type { GenerateOptions, Level, Vec } from '../core/types';
import { evolve, type EvolveOptions } from './evolve';
import { generate } from './generate';
import type { onward } from './onward';
import { findPlace, type PlaceOptions } from './places';
import { solve, type Solution, type SolveOptions } from './solve';

/** What the page asks for. Plain data only: maps carry functions, so they travel by name. */
export type Job =
  | { do: 'generate'; options: { mapId: string; seed: number; difficulty: number } }
  | { do: 'evolve'; level: Level; direction: 'harder' | 'easier'; seed: number; options?: EvolveOptions }
  | { do: 'solve'; level: Level; options?: SolveOptions }
  | { do: 'place'; level: Level; options: PlaceOptions }
  | { do: 'onward'; level: Level; tape: number[]; ticks: number[] };
export interface Question { id: number; job: Job }
export type Answer = { id: number; result: unknown; error?: undefined } | { id: number; error: string };

/** A worker does one job after the other, so what can wait gets its own. */
interface Lane {
  worker?: Worker | null;
  waiting: Map<number, { job: () => unknown; resolve(v: unknown): void; reject(e: unknown): void }>;
}
const soon: Lane = { waiting: new Map() }, ahead: Lane = { waiting: new Map() };
let nextId = 1;

function start(lane: Lane): Worker | null {
  if (lane.worker !== undefined) return lane.worker;
  if (typeof Worker === 'undefined') return lane.worker = null;
  const { waiting } = lane;
  try {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      const who = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error !== undefined) who?.reject(new Error(data.error)); else who?.resolve(data.result);
    };
    // The worker itself is broken: do everything here from now on, and what was left open too.
    w.onerror = () => {
      lane.worker = null;
      w.terminate();
      const left = [...waiting.values()];
      waiting.clear();
      for (const { job, resolve, reject } of left) try { resolve(job()); } catch (e) { reject(e); }
    };
    return lane.worker = w;
  } catch { return lane.worker = null; }
}

function ask<T>(job: Job, here: () => T, lane = soon): Promise<T> {
  const w = start(lane);
  // still a promise without a worker, so callers never see the difference
  if (!w) return Promise.resolve().then(here);
  return new Promise<T>((resolve, reject) => {
    const id = nextId++;
    lane.waiting.set(id, { job: here, resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, job } satisfies Question);
  });
}

/** Like `generate`, without freezing the picture. */
export function generateAsync(options: GenerateOptions): Promise<Level> {
  const { map, seed, difficulty } = options;
  return ask({ do: 'generate', options: { mapId: map.id, seed, difficulty } }, () => generate(options));
}

/** The same for a level that is only needed later. Holds nothing else up, and fails without a worker: the game is running. */
export function generateAhead({ map, seed, difficulty }: GenerateOptions): Promise<Level> {
  return ask({ do: 'generate', options: { mapId: map.id, seed, difficulty } }, () => { throw new Error('No worker to prepare a level'); }, ahead);
}

/** Like `evolve`, without freezing the picture. */
export const evolveAsync = (level: Level, direction: 'harder' | 'easier', seed: number, options?: EvolveOptions): Promise<Level> =>
  ask({ do: 'evolve', level, direction, seed, options }, () => evolve(level, direction, seed, options));

/** The same for a change that may never be needed, like `generateAhead`. */
export const evolveAhead = (level: Level, direction: 'harder' | 'easier', seed: number, options?: EvolveOptions): Promise<Level> =>
  ask({ do: 'evolve', level, direction, seed, options }, () => { throw new Error('No worker to prepare a level'); }, ahead);

/** Like `solve`, without freezing the picture. */
export const solveAsync = (level: Level, options?: SolveOptions): Promise<Solution> =>
  ask({ do: 'solve', level, options }, () => solve(level, options));

/** The same for a proof that may never be needed, like `generateAhead`. */
export const solveAhead = (level: Level, options?: SolveOptions): Promise<Solution> =>
  ask({ do: 'solve', level, options }, () => { throw new Error('No worker to solve a level meanwhile'); }, ahead);

/** Like `findPlace`, without freezing the picture. It waits behind a level that is being prepared, never in front of one that is needed now. */
export const placeAsync = (level: Level, options: PlaceOptions): Promise<Vec | null> =>
  ask({ do: 'place', level, options }, () => findPlace(level, options), ahead);

/** Like `onward`, while the game runs, so it fails without a worker. Not behind what is prepared for later: the player has just fallen. */
export const onwardAsync = (level: Level, tape: number[], ticks: number[]): Promise<ReturnType<typeof onward>> =>
  ask({ do: 'onward', level, tape, ticks }, () => { throw new Error('No worker to look for a way on'); });
