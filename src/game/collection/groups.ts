import { STARTERS } from '../../characters';
import { COLLECTIONS } from '../../characters/collections';
import { FIRST_PIECES, PIECE_SETS } from '../stock';

/** The two kinds of things one collects. */
export type Part = 'people' | 'pieces';
export const PARTS: readonly Part[] = ['people', 'pieces'];

/** Some that belong together. No name: those one began with, as long as nothing is known about where they belong. */
export interface Group { id: string; name: string | null; who: readonly string[] }

const FIRST: Record<Part, readonly string[]> = { people: STARTERS.map(c => c.id), pieces: FIRST_PIECES };
const SETS: Record<Part, readonly (Group & { name: string })[]> = {
  people: COLLECTIONS,
  pieces: PIECE_SETS.map(({ id, name, types }) => ({ id, name, who: types })),
};

/**
 * What there is to see for somebody who has these. Of the pieces, all of them:
 * it is no secret when they come. A collection of characters turns up with the
 * first one who has joined from it, and then shows who is still missing. Before
 * that nothing hints at it: whoever begins sees only the first ones. In the
 * order in which they turned up.
 */
export function groupsOf(part: Part, mine: readonly string[]): Group[] {
  if (part === 'pieces') return [...SETS.pieces];
  const first = FIRST[part], won = mine.filter(id => !first.includes(id));
  const since = ({ who }: Group): number => Math.min(...who.map(id => won.indexOf(id)).filter(i => i >= 0));
  const known = SETS[part].filter(set => since(set) < Infinity).sort((a, b) => since(a) - since(b));
  const rest = first.filter(id => !known.some(set => set.who.includes(id)));
  return [...(rest.length ? [{ id: 'first', name: null, who: rest }] : []), ...known];
}
/** Everybody one knows about: whoever is there, and the dark shapes of those who are missing. */
export const knownOf = (part: Part, mine: readonly string[]): string[] => groupsOf(part, mine).flatMap(group => group.who);
