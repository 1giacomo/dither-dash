import { overlaps, playerRect } from '../core/geometry';
import type { Level, Piece, PieceRuntime, PlayerState, World } from '../core/types';
import { pieceDef } from '../pieces';
import { createWorld } from './world';

/** Standing on nothing, see `createPlayer`. */
const NOTHING = -1;

/** What makes a piece the same one. Not its id: the engine may have given that to something else by now. */
const likeness = (p: Piece): string => JSON.stringify([p.type, p.col, p.row, p.cols, p.rows, p.rot, p.params]);

/** What was there before somebody took it away: a piece that comes back while the world stands still goes on from there. */
export class Gone {
  readonly states = new Map<string, PieceRuntime['state']>();
  /** What the player stood on, and on which part of it. */
  ground: { like: string; part: number } | null = null;
}

/**
 * Turns this world into the same moment in another version of its level, on the
 * same map: the player, the clock and every piece that is still there stay as they
 * are. A new piece begins with its first moment. It stays the same object, because
 * whoever watches the game takes another one for another try. `gone`: the same
 * one for all changes until the world moves on.
 */
export function swapLevel(world: World, level: Level, gone = new Gone()): void {
  const { player } = world, stood = world.pieces.find(rt => rt.piece.id === player.groundPiece), before = new Map(world.pieces.map(rt => [likeness(rt.piece), rt])), { pieces, base } = createWorld(level);
  if (stood) gone.ground = { like: likeness(stood.piece), part: player.groundPart };
  let ground = player.groundPiece > 0 ? NOTHING : player.groundPiece; // 0 = the map itself, which is still there
  for (const rt of pieces) {
    const like = likeness(rt.piece), state = before.get(like)?.state ?? gone.states.get(like);
    if (state) rt.state = state;
    if (ground === NOTHING && gone.ground?.like === like) { ground = rt.piece.id; player.groundPart = gone.ground.part; }
  }
  for (const [like, { state }] of before) gone.states.set(like, state);
  Object.assign(world, { level, pieces, base } satisfies Partial<World>);
  player.groundPiece = ground;
  if (ground === NOTHING) player.groundPart = 0;
  // a jump that began before is not cut short because the thumb was busy elsewhere
  player.jumping = false;
}

/** Would one of these new pieces appear right where the player is? A thin platform may: nobody gets stuck in one. */
export const landsOn = (player: Readonly<PlayerState>, pieces: readonly Piece[]): boolean => pieces.some(piece => {
  const def = pieceDef(piece.type), box = playerRect(player);
  return def.colliders({ piece, def, state: def.create(piece) }).some(c => c.kind !== 'oneway' && overlaps(box, c));
});
