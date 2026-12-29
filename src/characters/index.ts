import type { CharacterDef, View } from '../core/types';
import * as cast from './cast';
import { facingOf, frameOf, type Creature } from './creature';
import { danceOnKey, drawDanceOf, party } from './dance';
import { drawDeathOf, drawWinOf } from './effects';
import { moveOf, poseOf } from './pose';
import { drawSleepOf } from './sleep';

export { DEATH_TIME, WIN_TIME } from './effects';

/** The six everybody begins with, in this order. The first one is the default. */
export const STARTERS: readonly Creature[] = [cast.fib, cast.moss, cast.echo, cast.blip, cast.spike, cast.raw];

/**
 * Everybody else has to be met first: see src/game/encounters. From common to rare.
 * Drawn but not in the game: Hang and Tilt (hardly anything of them is where the
 * collision box is), Debug (too long), Byte, Cron and Patch (too close to Bit, Bug and Meg).
 */
export const STRANGERS = {
  /** Animals, more or less. */
  common: [
    cast.bug, cast.clip, cast.lag, cast.zip, cast.doze, cast.boot, cast.nil, cast.buffer, cast.mono, cast.paste,
    cast.jitter, cast.lint, cast.crash, cast.root, cast.swipe, cast.ping, cast.heap, cast.alpha, cast.skew, cast.fork,
    cast.crawl, cast.meg, cast.sync, cast.rex, cast.leak, cast.undo, cast.beta,
  ],
  /** Things that have no business walking around. */
  odd: [
    cast.cookie, cast.java, cast.caps, cast.pin, cast.kernel, cast.toast, cast.socket, cast.tick, cast.volt, cast.float,
    cast.floppy, cast.brick, cast.cache, cast.cursor, cast.draft, cast.burn, cast.cloud, cast.drift, cast.hex, cast.stack,
  ],
  /** Bones, ghosts and what crawled out of old machines. */
  rare: [
    cast.pop, cast.bot, cast.zed, cast.wrap, cast.freeze, cast.bare, cast.fetch, cast.retry, cast.phish, cast.trace,
    cast.tar, cast.sprite, cast.bit, cast.tty, cast.graph, cast.daemon,
  ],
} as const satisfies Record<string, readonly Creature[]>;
export type Rarity = keyof typeof STRANGERS;
/** How rare somebody is. Undefined: they were here from the beginning. */
export const rarityOf = (id: string): Rarity | undefined => (Object.keys(STRANGERS) as Rarity[]).find(r => STRANGERS[r].some(c => c.id === id));

/** Everybody in the game. Who of them can be played is up to src/game/roster.ts. */
export const CREATURES: readonly Creature[] = [...STARTERS, ...STRANGERS.common, ...STRANGERS.odd, ...STRANGERS.rare];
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
