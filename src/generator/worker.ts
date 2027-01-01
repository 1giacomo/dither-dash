import { mapById } from '../maps';
import type { Answer, Job, Question } from './async';
import { evolve } from './evolve';
import { generate } from './generate';
import { onward } from './onward';
import { findPlace } from './places';
import { solve } from './solve';

/** Runs one job. The same code answers in the worker and, where there are none, on the page. */
const work = (job: Job) =>
  job.do === 'generate' ? generate({ ...job.options, map: mapById(job.options.mapId) })
    : job.do === 'evolve' ? evolve(job.level, job.direction, job.seed, job.options)
    : job.do === 'place' ? findPlace(job.level, job.options)
    : job.do === 'onward' ? onward(job.level, job.tape, job.ticks)
    : solve(job.level, job.options);

const scope = globalThis as unknown as { onmessage: (e: MessageEvent<Question>) => void; postMessage(a: Answer): void };
scope.onmessage = ({ data: { id, job } }) => {
  try { scope.postMessage({ id, result: work(job) }); }
  catch (error) { scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) }); }
};
