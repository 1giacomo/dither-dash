/**
 * Medals that set themselves. This is the one place that says how.
 *
 * Every level comes with the best run the engine could find. It makes no
 * mistakes and never hesitates, so everybody else gets more time:
 *
 *   time for a medal = best run × `times` + `plus` seconds
 *
 * `plus` is for looking and reacting, which costs the same in every level and
 * matters most in short ones.
 *
 * - gold: you know the way, and hardly anything goes wrong. A good player gets there after some practice.
 * - silver: you go through without stopping. The careful run that first proved a level, not made for speed, gets this one.
 * - bronze: you make it, with time to look around. The first win usually does.
 *
 * Slower than that is still a win: the level counts as done, and the way on is open.
 */
export type Medal = 'bronze' | 'silver' | 'gold';
/** From the easiest to the best. */
export const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];

const RULE: Record<Medal, { times: number; plus: number }> = {
  bronze: { times: 3, plus: 2 },
  silver: { times: 1.6, plus: 0.6 },
  gold: { times: 1.2, plus: 0.3 },
};

const PER_SECOND = 60, PER_TENTH = PER_SECOND / 10;

/** The most ticks a medal allows, in whole tenths of a second. `best`: ticks of the engine's best run. */
export const limitOf = (medal: Medal, best: number): number =>
  Math.ceil((best * RULE[medal].times + RULE[medal].plus * PER_SECOND) / PER_TENTH) * PER_TENTH;

export const medalFor = (ticks: number, best: number): Medal | null =>
  [...MEDALS].reverse().find(m => ticks <= limitOf(m, best)) ?? null;

/** The next better one. null = there is none left. */
export const nextMedal = (medal: Medal | null): Medal | null => MEDALS[medal ? MEDALS.indexOf(medal) + 1 : 0] ?? null;

/** "6.4 s". Rounded up, and medals end on whole tenths, so whoever reads the same number has made it. */
export const seconds = (ticks: number): string => `${tenths(ticks)} s`;
export const tenths = (ticks: number): string => (Math.ceil(ticks / PER_TENTH) / 10).toFixed(1);

/** How far apart two runs are: "-0.25" is ahead, "+0.25" behind. */
export const gap = (ticks: number): string => `${ticks < 0 ? '-' : '+'}${(Math.abs(ticks) / PER_SECOND).toFixed(2)}`;
