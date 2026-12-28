import { PLAYER_H, PLAYER_W, STEP, TILE } from '../../core/constants';
import type { Collider, InputFrame, Piece, World } from '../../core/types';
import { MAPS } from '../../maps';
import { makePiece } from '..';
import { createWorld, stepWorld } from '../../sim/world';

/** What the tests in this folder share. */

export const COL = 12, ROW = 8, TOP = ROW * TILE;
export const keys = (over: Partial<InputFrame> = {}): InputFrame =>
  ({ left: false, right: false, up: false, down: false, jump: false, run: false, ...over });

export const place = (type: string, params: Record<string, number> = {}, over: Partial<Piece> = {}): Piece => {
  const piece = { ...makePiece(type, 1, COL, ROW), ...over };
  return { ...piece, params: { ...piece.params, ...params } };
};
/** Nothing but these pieces. The player waits far away until a test puts them somewhere. */
export function worldOf(...pieces: Piece[]): World {
  const world = createWorld({
    mapId: MAPS[0]!.id, seed: 1, difficulty: 0, start: { col: 0, row: 1 }, goal: { col: 31, row: 1 },
    pieces: pieces.map((p, i) => ({ ...p, id: i + 1 })),
  });
  world.base = [];
  world.player.dead = true; // the world goes on without them
  return world;
}
export function putPlayer(w: World, centre: number, feet: number): void {
  Object.assign(w.player, { x: centre - PLAYER_W / 2, y: feet - PLAYER_H, vx: 0, vy: 0, dead: false, grounded: false, groundPiece: -1 });
}
export const run = (w: World, seconds: number, input = keys(), each?: () => void) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) { stepWorld(w, input); each?.(); }
};
export const solids = (w: World, i = 0): Collider[] => w.pieces[i]!.def.colliders(w.pieces[i]!);
export const feet = (w: World) => w.player.y + PLAYER_H;
export const middle = (c: { x: number; w: number }) => c.x + c.w / 2;
/** Put the player on the first thing there is to stand on and let them settle. */
export function standOn(w: World, part = 0): void {
  const c = solids(w).find(s => s.part === part)!;
  putPlayer(w, middle(c), c.y - 1);
  for (let i = 0; i < 30 && !w.player.grounded; i++) stepWorld(w, keys());
}
