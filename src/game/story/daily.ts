import type { Level } from '../../core/types';
import { generate, pack, solve } from '../../generator';
import { mapById, MAPS } from '../../maps';
import { polish } from './make/polish';
import type { Stage } from './stage';

/**
 * The level of the day: the date picks the map, the seed and how hard it is, and
 * the engine does the rest. No server is needed, because the same numbers always
 * build the same level. Only the caller looks at a clock.
 */

/** Ids of these levels begin with this. */
export const DAY = 'day-';
/** The week starts gently on Monday, and Sunday is the hard one. */
const MONDAY = 0.25, SUNDAY = 0.75;
/** Changes that are tried to make the best run faster. Always the same number, so everybody gets the same time to beat. */
const TRIES = 900;

export interface Day { id: string; mapId: string; seed: number; difficulty: number }

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
/** What the calendar on the wall says, wherever that wall is. */
export function dayOf(date: Date): Day {
  const [y, m, d] = [date.getFullYear(), date.getMonth(), date.getDate()], number = Math.round(Date.UTC(y, m, d) / 86_400_000);
  // through all maps before one comes again, and never two neighbours in a row
  let stride = 5;
  while (gcd(stride, MAPS.length) > 1) stride++;
  const weekday = (number + 3) % 7; // 1 January 1970 was a Thursday
  return {
    id: `${DAY}${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    mapId: MAPS[(number * stride) % MAPS.length]!.id, seed: number, difficulty: MONDAY + ((SUNDAY - MONDAY) * weekday) / 6,
  };
}

export function buildDay({ id, mapId, seed, difficulty }: Day, tries = TRIES): Stage {
  const map = mapById(mapId), level: Level = generate({ map, seed, difficulty });
  return { id, name: map.name, level: { ...level, proof: pack(polish(level, solve(level).inputs, tries)) } };
}

const known = new Map<string, Promise<Stage>>();
/** Builds it in a worker of its own, because it takes a few seconds. Only once, however often it is asked for. */
export function dayStage(day: Day): Promise<Stage> {
  let stage = known.get(day.id);
  if (!stage) {
    known.set(day.id, stage = build(day));
    // next time it may work
    stage.catch(() => known.delete(day.id));
  }
  return stage;
}
function build(day: Day): Promise<Stage> {
  const here = () => new Promise<Stage>((resolve, reject) => setTimeout(() => { try { resolve(buildDay(day)); } catch (e) { reject(e); } }));
  if (typeof Worker === 'undefined') return here();
  return new Promise<Stage>((resolve, reject) => {
    let worker: Worker;
    try { worker = new Worker(new URL('./daily-worker.ts', import.meta.url), { type: 'module' }); } catch { here().then(resolve, reject); return; }
    worker.onmessage = ({ data }: MessageEvent<Stage>) => { worker.terminate(); resolve(data); };
    // no worker, or a broken one: then the page does it, and stands still for a moment
    worker.onerror = () => { worker.terminate(); here().then(resolve, reject); };
    worker.postMessage(day);
  });
}
