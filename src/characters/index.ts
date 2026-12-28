import type { CharacterDef, View } from '../core/types';
import { blip } from './blip';
import { character, type Creature } from './creature';
import { drawDeathOf, drawWinOf } from './effects';
import { hex } from './hex';
import { moss } from './moss';

export { DEATH_TIME, WIN_TIME } from './effects';

export const CREATURES: readonly Creature[] = [blip, moss, hex];
export const CHARACTERS: readonly CharacterDef[] = CREATURES.map(character);

type Effect = (g: CanvasRenderingContext2D, character: CharacterDef, x: number, y: number, age: number, view: View) => void;
const effect = (draw: typeof drawDeathOf): Effect => (g, { id }, x, y, age, view) => {
  const creature = CREATURES.find(c => c.id === id);
  if (creature) draw(g, creature, x, y, age, view);
};

/** The character breaks into pixels. (x, y) as in PlayerState, age in seconds. Nothing is left after DEATH_TIME. */
export const drawDeath = effect(drawDeathOf);
/** A jump for joy. Draw it instead of the character, for as long as you like: after WIN_TIME it just looks happy. */
export const drawWin = effect(drawWinOf);
