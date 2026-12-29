import { TILE } from '../core/constants';
import type { Level, View } from '../core/types';
import { capArt, drawCap } from '../design/caps';
import { lessonOf, type Move } from '../maps/lessons';
import { capsFor, type ControlName } from './controls';

/** What each lesson shows. The last one is the new move, and its key goes down now and then. */
const SIGNS: Record<Move, readonly ControlName[]> = { jump: ['move', 'jump'], high: ['jump'], run: ['run'], drop: ['drop'], wall: ['jump'] };
/** Seconds from press to press, and how much of that the key stays down. Longer where it has to be held. */
const BEAT = 1.4, TAP = 0.25, HOLD = 0.65;
const HELD: readonly Move[] = ['high', 'run'];
const GAP = 5;

/** The keys of a lesson, or the buttons of the gamepad in hand, in the air above its sign. Nothing in any other level. */
export function signOf(level: Level): { caps: string[]; x: number; y: number } | null {
  const lesson = lessonOf(level.mapId);
  if (!lesson) return null;
  const caps = SIGNS[lesson.move].flatMap(name => capsFor(name).slice(0, 1)), w = caps.reduce((sum, cap) => sum + capArt(cap).w, GAP * (caps.length - 1));
  return { caps, x: Math.round((lesson.sign.col + 0.5) * TILE - w / 2), y: lesson.sign.row * TILE - 6 };
}

export function drawSign(g: CanvasRenderingContext2D, level: Level, { time, calm }: View): void {
  const sign = signOf(level), lesson = lessonOf(level.mapId);
  if (!sign || !lesson) return;
  const down = !calm && (time / BEAT) % 1 < (HELD.includes(lesson.move) ? HOLD : TAP);
  let { x } = sign;
  sign.caps.forEach((cap, i) => { x += drawCap(g, cap, x, sign.y - capArt(cap).h, down && i === sign.caps.length - 1) + GAP; });
}
