/** Things in a ring: after the last one comes the first. For everything one leafs through. */

/** The one before or after, round and round. −1 = there is none. */
export const beside = (count: number, at: number, by: number): number => (count ? (((at + by) % count) + count) % count : -1);

/** The shorter way from one place to another, in steps to the right. Places may lie between two things. */
export function wayTo(count: number, from: number, to: number): number {
  const way = (((to - from) % count) + count) % count;
  return way > count / 2 ? way - count : way;
}

/** The share of the way that is left after a second: quick at first, then soft. */
const LEFT = 0.0002;
/** Where something is that slides to its place, `passed` seconds later. `calm`: it is there at once. */
export function slide(count: number, from: number, to: number, passed: number, calm: boolean): number {
  const way = wayTo(count, from, to), left = way * LEFT ** passed;
  return calm || Math.abs(left) < 0.004 ? to : beside(count, to, -left);
}
