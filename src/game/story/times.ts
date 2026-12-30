/** Everything in the story is about time. A tick is a sixtieth of a second, so hundredths tell any two runs apart. */
const PER_SECOND = 60;

/** "3.42". Rounded up, so nobody is ever shown a better time than they had. */
export const clock = (ticks: number): string => (Math.ceil((ticks * 100) / PER_SECOND) / 100).toFixed(2);
/** "3.42 s", for reading and for screen readers. */
export const seconds = (ticks: number): string => `${clock(ticks)} s`;

/** How far apart two runs are: "-0.25" is ahead, "+0.25" behind. */
export const gap = (ticks: number): string => `${ticks < 0 ? '-' : '+'}${(Math.abs(ticks) / PER_SECOND).toFixed(2)}`;
