import { MAPS } from '../../maps';
import type { World } from './board';
import type { Stage } from './stage';

/** The levels of the story. They are made with `tools/story.mjs`: one file for each world, plain data. */

/** Levels in each world, once it is complete. */
export const LEVELS = 8;
/** The worlds in the order one travels through them: gentle ones first, like in the menu. */
export const WORLDS: readonly string[] = MAPS.map(m => m.id);

const files = import.meta.glob<Stage[]>('./levels/*.json', { eager: true, import: 'default' });

/** Every world that has levels. */
export const JOURNEY: readonly World[] = MAPS.flatMap(({ id, name }) => {
  const stages = files[`./levels/${id}.json`];
  return stages?.length ? [{ mapId: id, name, stages }] : [];
});
