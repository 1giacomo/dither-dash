import type { Level } from '../core/types';
import { MAPS, mapById } from '../maps';

/** Something odd about a level that only changes how it is drawn. It lasts until the level is beaten. */
export type Twist =
  /** It arrived with the colours of another world: the map with this id. */
  | { kind: 'broken'; look: string }
  /** The lights are out. Only the player, what hurts and the flag give some. */
  | { kind: 'dark' };

/** How often, and from which round on: whoever sees one should know what a level looks like. */
const BROKEN = 1 / 30, BROKEN_FROM = 4, DARK = 1 / 10, DARK_FROM = 8;

/** Maps whose colours this one can wear: a backdrop needs as many as its own world has. */
export const looksFor = (mapId: string): string[] => {
  const own = mapById(mapId);
  return MAPS.filter(m => m.theme.id !== own.theme.id && m.theme.sky.length >= own.theme.sky.length).map(m => m.id);
};

/**
 * What is odd about the level that is just arriving. Mostly nothing.
 * `known`: the player has just beaten it with less in it. The lights only go out where one has been before.
 */
export function twistFor(level: Level, round: number, known: boolean, random: () => number = Math.random): Twist | null {
  if (known && round >= DARK_FROM && random() < DARK) return { kind: 'dark' };
  if (round < BROKEN_FROM || random() >= BROKEN) return null;
  const looks = looksFor(level.mapId), look = looks[Math.floor(random() * looks.length)];
  return look ? { kind: 'broken', look } : null;
}

/** A remembered one, if it still makes sense. */
export function readTwist(value: unknown, level: Level | null): Twist | null {
  if (!level || !value || typeof value !== 'object') return null;
  const { kind, look } = value as Record<string, unknown>;
  if (kind === 'dark') return { kind };
  return kind === 'broken' && looksFor(level.mapId).some(id => id === look) ? { kind, look: look as string } : null;
}
