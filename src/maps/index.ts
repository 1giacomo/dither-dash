import type { MapDef } from '../core/types';
import { MAPS } from './layouts';
import { lessonOf } from './lessons';

/** The map menu is in ./select, apart from this file, because it needs a browser. */
export { baseAt, mapColliders } from './base';
export { drawBase } from './draw-base';
export { MAPS };

export function mapById(id: string): MapDef {
  const map = MAPS.find(m => m.id === id) ?? lessonOf(id)?.map ?? shaped(id);
  if (!map) throw new Error(`There is no map called "${id}"`);
  return map;
}

/** The map a level belongs to, whatever its shape: 'sugar-rush' for 'sugar-rush/2'. */
export const worldOf = (id: string): string => id.split('/')[0]!;

const known = new Map<string, MapDef>();
/** A map in one of its other shapes. Always the same object, like the maps in the list. */
function shaped(id: string): MapDef | undefined {
  let map = known.get(id);
  if (!map) {
    const [name, nr] = id.split('/'), whole = MAPS.find(m => m.id === name), shape = whole?.shapes?.[Number(nr) - 1];
    if (whole && shape) known.set(id, map = { ...whole, ...shape, id, shapes: undefined });
  }
  return map;
}
/** All the ways this map can be laid out, its own first. */
export const allShapes = (map: MapDef): MapDef[] => [map, ...(map.shapes ?? []).map((_, i) => shaped(`${map.id}/${i + 1}`)!)];
