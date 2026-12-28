import type { GenerateOptions, Level } from '../core/types';
import { MAPS } from '../maps';
import { evolve, type EvolveOptions } from './evolve';
import { generate } from './generate';
import { solve, type Solution, type SolveOptions } from './solve';

/** What the page asks for. Plain data only: maps carry functions, so they travel by name. */
export type Job =
  | { do: 'generate'; options: { mapId: string; seed: number; difficulty: number } }
  | { do: 'evolve'; level: Level; direction: 'harder' | 'easier'; seed: number; options?: EvolveOptions }
  | { do: 'solve'; level: Level; options?: SolveOptions };
export interface Question { id: number; job: Job }
export type Answer = { id: number; result: unknown; error?: undefined } | { id: number; error: string };

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, { job: () => unknown; resolve(v: unknown): void; reject(e: unknown): void }>();

function start(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined') return worker = null;
  try {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<Answer>) => {
      const who = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error !== undefined) who?.reject(new Error(data.error)); else who?.resolve(data.result);
    };
    // The worker itself is broken: do everything here from now on, and what was left open too.
    w.onerror = () => {
      worker = null;
      w.terminate();
      const left = [...waiting.values()];
      waiting.clear();
      for (const { job, resolve, reject } of left) try { resolve(job()); } catch (e) { reject(e); }
    };
    return worker = w;
  } catch { return worker = null; }
}

function ask<T>(job: Job, here: () => T): Promise<T> {
  const w = start();
  // still a promise without a worker, so callers never see the difference
  if (!w) return Promise.resolve().then(here);
  return new Promise<T>((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { job: here, resolve: resolve as (v: unknown) => void, reject });
    w.postMessage({ id, job } satisfies Question);
  });
}

/** Like `generate`, without freezing the picture. */
export function generateAsync(options: GenerateOptions): Promise<Level> {
  const { map, seed, difficulty } = options;
  // a map the worker does not know has to be done here
  if (!MAPS.includes(map)) return Promise.resolve().then(() => generate(options));
  return ask({ do: 'generate', options: { mapId: map.id, seed, difficulty } }, () => generate(options));
}

/** Like `evolve`, without freezing the picture. */
export const evolveAsync = (level: Level, direction: 'harder' | 'easier', seed: number, options?: EvolveOptions): Promise<Level> =>
  ask({ do: 'evolve', level, direction, seed, options }, () => evolve(level, direction, seed, options));

/** Like `solve`, without freezing the picture. */
export const solveAsync = (level: Level, options?: SolveOptions): Promise<Solution> =>
  ask({ do: 'solve', level, options }, () => solve(level, options));
