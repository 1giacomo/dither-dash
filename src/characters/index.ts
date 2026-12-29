import type { CharacterDef, View } from '../core/types';
import * as cast from './cast';
import { facingOf, frameOf, type Creature } from './creature';
import { danceOnKey, drawDanceOf, party } from './dance';
import { drawDeathOf, drawWinOf } from './effects';
import { moveOf, poseOf } from './pose';
import { drawSleepOf } from './sleep';

export { DEATH_TIME, WIN_TIME } from './effects';

/** Who can be played, in this order. The first one is the default. To add somebody from ./cast, name them here. */
export const CREATURES: readonly Creature[] = [
  cast.fib,
  cast.moss,
  cast.echo,
  cast.blip,
  cast.spike,
  cast.raw,
];
/** Turn a creature into what the game draws. */
const character = (c: Creature): CharacterDef => ({
  id: c.id, name: c.name, color: c.color, shade: c.shade,
  draw(g, player, view) {
    if (party.on && moveOf(player) === 'idle') return drawDanceOf(g, c, player.x, player.y, player.facing, view);
    frameOf(c, poseOf(player, view, c.legs, c.offset)).paint(g, Math.round(player.x), Math.round(player.y), facingOf(player), c);
  },
});
if (typeof window !== 'undefined') danceOnKey(window);
export const CHARACTERS: readonly CharacterDef[] = CREATURES.map(character);

type Effect = (g: CanvasRenderingContext2D, character: CharacterDef, x: number, y: number, age: number, view: View) => void;
const effect = (draw: typeof drawDeathOf): Effect => (g, { id }, x, y, age, view) => {
  const creature = CREATURES.find(c => c.id === id);
  if (creature) draw(g, creature, x, y, age, view);
};

/** The character breaks into pixels. (x, y) as in PlayerState, age in seconds. Nothing is left after DEATH_TIME. */
export const drawDeath = effect(drawDeathOf);
/** A moment of joy. Draw it instead of the character, for as long as you like: after WIN_TIME it just looks happy. */
export const drawWin = effect(drawWinOf);

/** The same character, asleep where it stands. */
export function asleep(character: CharacterDef): CharacterDef {
  const creature = CREATURES.find(c => c.id === character.id);
  return creature ? { ...character, draw: (g, player, view) => drawSleepOf(g, creature, player.x, player.y, player.facing, view) } : character;
}
