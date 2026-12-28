/** An empty stage for testing one hazard at a time, away from maps and other pieces. */
import { PLAYER_H, PLAYER_W, STEP } from '../../core/constants';
import { pieceRect } from '../../core/geometry';
import type { Collider, InputFrame, PieceDef, Rot, SimEvent, World } from '../../core/types';
import { MAPS } from '../../maps';
import { box } from '../kit';
import { makePiece, pieceDef } from '..';
import { createWorld, stepWorld } from '../../sim/world';

export const COL = 14, ROW = 7;
export const IDLE: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
export const ticks = (seconds: number): number => Math.round(seconds / STEP);

interface Setup { rot?: Rot; params?: Record<string, number>; cols?: number; rows?: number }

/** One hazard in the middle of an empty world. The player waits out of the way. */
export function stage(type: string, { rot = 0, params = {}, cols, rows }: Setup = {}): World {
  const def = pieceDef(type), piece = makePiece(type, 1, COL, ROW, rot);
  const [w, h] = [cols ?? def.size.cols, rows ?? def.size.rows];
  [piece.cols, piece.rows] = rot % 2 ? [h, w] : [w, h];
  Object.assign(piece.params, params);
  const world = createWorld({ mapId: MAPS[0]!.id, seed: 1, difficulty: 0, start: { col: 0, row: 0 }, goal: { col: 31, row: 17 }, pieces: [piece] });
  world.base = [];
  park(world);
  return world;
}
export const hazard = (w: World) => w.pieces[0]!;
export const area = (w: World) => pieceRect(hazard(w).piece);
export const deadlyParts = (w: World): Collider[] => hazard(w).def.colliders(hazard(w)).filter(c => c.kind === 'hazard');
export const solidParts = (w: World): Collider[] => hazard(w).def.colliders(hazard(w)).filter(c => c.kind === 'solid');

/** Solid ground whose top is at `y`. */
export function floorAt(w: World, y: number): void {
  w.base = [box({ x: 0, y, w: 512, h: 16 }, 'solid')];
}

/** Put the player's middle at a point, standing still. */
export function put(w: World, x: number, y: number): void {
  Object.assign(w.player, { x: x - PLAYER_W / 2, y: y - PLAYER_H / 2, vx: 0, vy: 0, grounded: false, dead: false });
}
/** Stand the player on a height. */
export const stand = (w: World, x: number, floor: number): void => put(w, x, floor - PLAYER_H / 2);
export const park = (w: World): void => put(w, 5, 7);

/** Let time pass while the player waits somewhere safe. */
export function wait(w: World, seconds: number): void {
  for (let i = 0; i < ticks(seconds); i++) { park(w); stepWorld(w, IDLE); }
}
/** Hold the player at a point: when does it kill there? One entry per tick. */
export function watch(w: World, x: number, y: number, seconds: number): boolean[] {
  return Array.from({ length: ticks(seconds) }, () => {
    put(w, x, y);
    stepWorld(w, IDLE);
    return w.player.dead;
  });
}
/** Play on with the same keys. Returns everything that happened. */
export function play(w: World, seconds: number, keys: Partial<InputFrame> = {}): SimEvent[] {
  const events: SimEvent[] = [];
  for (let i = 0; i < ticks(seconds); i++) events.push(...stepWorld(w, { ...IDLE, ...keys }));
  return events;
}
/** Longest stretch of `value`, in seconds. */
export function longest(list: readonly boolean[], value: boolean): number {
  let best = 0, now = 0;
  for (const v of list) { now = v === value ? now + 1 : 0; best = Math.max(best, now); }
  return best * STEP;
}

/** Every corner of what a hazard can be set to: all numbers at their smallest and largest, and all sizes. */
export function extremes(def: PieceDef<any>): Setup[] {
  const specs = def.params ?? [], small = def.minSize ?? def.size, large = def.maxSize ?? def.size;
  const sets = [{}, Object.fromEntries(specs.map(s => [s.key, s.min])), Object.fromEntries(specs.map(s => [s.key, s.max]))];
  for (const s of specs) sets.push({ [s.key]: s.min }, { [s.key]: s.max });
  return (def.rotations ?? [0]).flatMap(rot => [small, def.size, large].flatMap(size => sets.map(params => ({ rot, params, ...size }))));
}
