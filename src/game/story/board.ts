import { COLS, HEIGHT, PLAYER_H, PLAYER_W, ROWS, WIDTH } from '../../core/constants';
import type { Rect } from '../../core/types';
import type { Stage } from './stage';

/** The board without its looks: where the places are, which ones are open, and how one gets from here to there. */

/** One world on the way, with its levels in order. */
export interface World { mapId: string; name: string; stages: readonly Stage[] }

/** Pixels of a small picture per tile, and the frame around it. */
export const DOT = 2, FRAME = 2;
export const PLACE = { w: COLS * DOT + 2 * FRAME, h: ROWS * DOT + 2 * FRAME };
/** px from one place to the next, and at the ends of a world. */
const STEP = PLACE.w + 18, EDGE = 20;
/** Up and down like hills. The first of a world is always at the same height. */
const HILLS = [8, -24, -56, -32, 10, 42, 18, -14];
/** This many open levels may be left behind. One hard level never blocks the way. */
const SKIP = 2;

export interface Place { stage: Stage; world: number; /** Its number within the world, from 1. */ nr: number; box: Rect }
export interface Land { world: World; x: number; w: number; /** The first and the last of its places. */ from: number; to: number }

export interface Journey { places: readonly Place[]; lands: readonly Land[]; w: number }

/** Lays out all worlds side by side, from left to right. */
export function layOut(worlds: readonly World[]): Journey {
  const places: Place[] = [], lands: Land[] = [], middle = Math.round(HEIGHT * 0.46);
  let x = 0;
  worlds.forEach((world, i) => {
    const from = places.length;
    world.stages.forEach((stage, n) => places.push({
      stage, world: i, nr: n + 1, box: { x: x + EDGE + n * STEP, y: middle + HILLS[n % HILLS.length]!, w: PLACE.w, h: PLACE.h },
    }));
    const w = EDGE + world.stages.length * STEP;
    lands.push({ world, x, w, from, to: places.length - 1 });
    x += w;
  });
  x += EDGE;
  // a short journey still fills the whole screen
  const spare = Math.max(0, WIDTH - x), first = lands[0], last = lands[lands.length - 1], before = Math.floor(spare / 2);
  if (first && last) {
    for (const land of lands) land.x += before;
    for (const { box } of places) box.x += before;
    first.x = 0; first.w += before;
    last.w += EDGE + spare - before;
  }
  return { places, lands, w: x + spare };
}

/** Which places can be played: all that are done, and the next few after them. */
export function openPlaces(done: readonly boolean[]): boolean[] {
  let missing = 0;
  return done.map(d => { const open = d || missing <= SKIP; if (!d) missing++; return open; });
}

/** Where a character stands on a place: the top left corner of its box. */
export const standOn = ({ box }: Place) => ({ x: box.x + (box.w - PLAYER_W) / 2, y: box.y - PLAYER_H });

/** Seconds for a jump from one place to the next, and when somebody is in a hurry. */
const HOP = 0.3, QUICK = 0.1;
/** This many places away and it is far. */
const FAR = 3;

/** Somebody on their way from place to place, one after the other. */
export class Walker {
  /** 0…1 on the way from `at` to the next place. */
  private part = 0;
  private to: number;
  private dir: -1 | 0 | 1 = 0;
  facing: 1 | -1 = 1;
  constructor(private places: readonly Place[], public at: number) { this.to = at; }

  /** Where they will end up. */
  get goal(): number { return this.to; }
  get moving(): boolean { return this.dir !== 0; }
  /** Go to this place. */
  go(to: number): void { this.to = Math.max(0, Math.min(this.places.length - 1, to)); }
  /** Be there at once. */
  jump(to: number): void { this.go(to); this.at = this.to; this.part = 0; this.dir = 0; }

  step(seconds: number): void {
    let left = seconds;
    while (left > 0) {
      if (!this.dir) {
        this.dir = Math.sign(this.to - this.at) as -1 | 0 | 1;
        if (!this.dir) return;
        this.facing = this.dir;
      }
      const hop = Math.abs(this.to - this.at) > FAR ? QUICK : HOP, needs = (1 - this.part) * hop;
      if (left < needs) { this.part += left / hop; return; }
      left -= needs;
      this.at += this.dir; this.part = 0; this.dir = 0;
    }
  }

  /** Where they are now, in the air or standing. `rise`: px/s up or down, for the drawing. */
  get pos(): { x: number; y: number; rise: number } {
    const a = standOn(this.places[this.at]!);
    if (!this.dir) return { ...a, rise: 0 };
    const b = standOn(this.places[this.at + this.dir]!), t = this.part, high = 14 + Math.max(0, a.y - b.y) * 0.3;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 4 * high * t * (1 - t), rise: (b.y - a.y - 4 * high * (1 - 2 * t)) / HOP };
  }
}
