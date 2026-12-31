import { TILE } from '../core/constants';
import type { Level, View } from '../core/types';
import { capArt, drawCap } from '../design/caps';
import { lessonOf } from '../maps/lessons';
import { capsFor } from './controls';

/** Seconds from press to press, and how much of that the key stays down. Longer where it has to be held. */
const BEAT = 1.4, TAP = 0.25, HOLD = 0.65;
const GAP = 5;

export interface Shown { caps: string[]; x: number; y: number; held: boolean }
/** The keys of a lesson, or the buttons of the gamepad in hand, in the air above their places. Nothing in any other level. A trap says nothing until somebody is in it. */
export function signsOf(level: Level, trapped = false): Shown[] {
  const lesson = lessonOf(level.mapId);
  if (!lesson || (lesson.trap && !trapped)) return [];
  return lesson.signs.map(({ show, col, row, held = false }) => {
    const caps = show.flatMap(name => capsFor(name).slice(0, 1)), w = caps.reduce((sum, cap) => sum + capArt(cap).w, GAP * (caps.length - 1));
    return { caps, x: Math.round((col + 0.5) * TILE - w / 2), y: row * TILE - 6, held };
  });
}

/** The last cap of each sign goes down now and then. */
export function drawSigns(g: CanvasRenderingContext2D, level: Level, { time, calm }: View, trapped = false): void {
  for (const { caps, x: left, y, held } of signsOf(level, trapped)) {
    const down = !calm && (time / BEAT) % 1 < (held ? HOLD : TAP);
    let x = left;
    caps.forEach((cap, i) => { x += drawCap(g, cap, x, y - capArt(cap).h, down && i === caps.length - 1) + GAP; });
  }
}
