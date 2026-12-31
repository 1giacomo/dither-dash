import type { MapDef } from '../core/types';
import { MAPS } from './layouts';
import { lessonOf } from './lessons';

/** The map menu is in ./select, apart from this file, because it needs a browser. */
export { baseAt, mapColliders } from './base';
export { drawAround, drawBase } from './draw-base';
export { MAPS };

export function mapById(id: string): MapDef {
  const map = MAPS.find(m => m.id === id) ?? lessonOf(id)?.map;
  if (!map) throw new Error(`There is no map called "${id}"`);
  return map;
}
