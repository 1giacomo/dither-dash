/**
 * The brain of the game: builds levels, proves that they can be beaten and
 * decides how hard the next one should be.
 */
export { generate } from './generate';
export { evolve, type EvolveOptions } from './evolve';
export { replay, solve, track, type Solution, type SolveOptions } from './solve';
export { evolveAhead, evolveAsync, generateAhead, generateAsync, onwardAsync, placeAsync, solveAhead, solveAsync } from './async';
export { canFetch, findPlace, type PlaceOptions } from './places';
export { Director, type Advice } from './director';
export { Habits } from './habits';
export { onward } from './onward';
export type { Way } from './block';
export { pack } from './tape';
