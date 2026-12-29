import { load, save } from './storage';

/**
 * Everything that can be won in Infinite, counted in one place. Whoever wants to
 * hand something out for it (a new character, say) listens here:
 *
 *   onPrize(prize => { if (prizeCount(prize) === 1) … })
 */
export const PRIZES = {
  /** A golden pixel, brought through five levels without falling. */
  golden: 'Golden pixels',
  /** No help, thanks, and then won anyway. */
  stubborn: 'Marks for stubbornness',
  /** Beaten in the colours of another world. */
  broken: 'Broken levels',
} as const;
export type Prize = keyof typeof PRIZES;

let counts: Partial<Record<Prize, number>> | null = null;
const listeners = new Set<(prize: Prize) => void>();
/** Read once, then kept here: without storage they count for as long as the page is open. */
const known = (): Partial<Record<Prize, number>> => counts ??= { ...(load().prizes ?? {}) };

export function prizeCount(prize: Prize): number {
  const n = known()[prize];
  return typeof n === 'number' && n > 0 ? Math.floor(n) : 0;
}
export function winPrize(prize: Prize): void {
  counts = { ...known(), [prize]: prizeCount(prize) + 1 };
  save({ prizes: counts });
  for (const tell of listeners) tell(prize);
}
/** Returns a function that stops listening. */
export function onPrize(tell: (prize: Prize) => void): () => void {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}
/** For tests: as if the page had just been opened. */
export const forgetPrizes = (): void => { counts = null; };
