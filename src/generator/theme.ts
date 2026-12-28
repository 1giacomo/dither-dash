import type { Rng } from '../core/rng';
import type { PieceDef } from '../core/types';
import { makePiece, PIECES } from '../pieces';
import { probe } from './probe';

/** The few kinds of pieces a level is made of. A small cast makes a level about something. */
export interface Theme {
  /** Nothing special, always there to stand on. */
  plain: PieceDef[];
  /** Things to stand on that do something. */
  special: PieceDef[];
  hazards: PieceDef[];
  gadgets: PieceDef[];
}

const kinds = new Map<string, { inert: boolean; bounce: boolean; stands: boolean }>();
/** What the default version of a piece is like. */
export function kind(def: PieceDef): { inert: boolean; bounce: boolean; stands: boolean } {
  let k = kinds.get(def.type);
  if (!k) {
    const p = probe(makePiece(def.type, 1, 12, 8));
    kinds.set(def.type, k = { inert: p.inert && !p.hazards.length, bounce: p.bounce > 0, stands: p.spans.length > 0 });
  }
  return k;
}

/** Harmless, never changes, and holds the player up. */
export const isPlain = (d: PieceDef): boolean => d.role === 'support' && d.danger < 0.05 && !d.needsSurface && kind(d).inert && kind(d).stands
  && !probe(makePiece(d.type, 1, 12, 8)).rest.some(c => c.belt || (c.grip ?? 1) !== 1);

export function pickTheme(rng: Rng, difficulty: number): Theme {
  const some = (list: readonly PieceDef[], count: number, worst: number): PieceDef[] => {
    const fit = list.filter(d => d.danger <= worst);
    // when nothing is gentle enough, take the gentlest
    const from = fit.length ? fit : [...list].sort((a, b) => a.danger - b.danger).slice(0, 1);
    // the harder the level, the more the nasty ones get picked
    return from.map(d => ({ d, w: rng.next() + d.danger * (difficulty - 0.4) * 0.8 })).sort((a, b) => b.w - a.w).slice(0, count).map(x => x.d);
  };
  const supports = PIECES.filter(d => d.role === 'support');
  const plain = supports.filter(isPlain), special = supports.filter(d => !isPlain(d));
  return {
    plain: rng.shuffle(plain).slice(0, 2),
    special: some(special, difficulty < 0.15 ? 1 : rng.int(1, difficulty < 0.6 ? 2 : 3), 0.2 + 0.8 * difficulty),
    hazards: some(PIECES.filter(d => d.role === 'hazard'), difficulty < 0.15 ? 1 : difficulty < 0.6 ? 2 : 3, 0.35 + 0.65 * difficulty),
    gadgets: some(PIECES.filter(d => d.role === 'gadget'), difficulty < 0.3 ? 1 : 2, 0.25 + 0.75 * difficulty),
  };
}
