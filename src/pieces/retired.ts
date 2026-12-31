/** Pieces that were taken out of the game. A level that still has one loads without it. */
const RETIRED: ReadonlySet<string> = new Set(['power.save', 'landmark.cake']);
export const isRetired = (type: unknown): boolean => typeof type === 'string' && RETIRED.has(type);
