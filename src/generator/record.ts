import type { Collider, Piece, PieceDef, PieceRuntime, PieceState, World } from '../core/types';
import { pieceDef } from '../pieces';
import { createPlayer, movePieces } from '../sim/world';

/** Ticks a piece is watched to see what it does. */
const WATCH = 360, EVERY = 12;

/**
 * What a piece does when nobody touches it, tick by tick. Pieces that never
 * look at the player do this in every possible run, so it only has to be
 * worked out once.
 */
export class Recording {
  readonly states: PieceState[] = [];
  private readonly shapes: Collider[][] = [];
  /** Does the same whatever the player does. */
  readonly independent: boolean;
  /** Changes by itself, so it matters when one arrives. */
  readonly moving: boolean;
  /** Where one could stand on it, at one time or another. */
  readonly footing: Collider[] = [];
  private readonly rt: PieceRuntime;
  private readonly world: World;

  constructor(readonly piece: Piece, readonly def: PieceDef) {
    const player = { ...createPlayer({ x: -9999, y: -9999 }), dead: true }, rt = this.rt = { piece, def, state: def.create(piece) };
    const at = { col: 0, row: 0 };
    let looked = false;
    const pieces = [rt];
    this.world = {
      level: { mapId: '', seed: 0, difficulty: 0, start: at, goal: at, pieces: [piece] },
      time: 0, tick: 0, base: [], god: false,
      // whoever asks for these does not live in a world of its own
      get player() { looked = true; return player; },
      get pieces() { return pieces; },
    };
    this.keep();
    if (def.step) {
      const first = JSON.stringify(this.shapes[0]);
      let moving = false;
      for (let t = EVERY; t <= WATCH; t += EVERY) {
        const now = this.colliders(t);
        moving ||= JSON.stringify(now) !== first;
        this.footing.push(...now.filter(c => c.kind !== 'hazard'));
      }
      this.moving = moving || !!def.force;
    } else this.moving = false;
    this.footing.push(...this.shapes[0]!.filter(c => c.kind !== 'hazard'));
    this.independent = !looked && !def.onContact && !def.pickUp;
  }

  private keep(): void {
    this.states.push({ ...this.rt.state });
    this.shapes.push(this.def.colliders(this.rt).map(c => ({ ...c })));
  }
  private until(tick: number): void {
    while (this.states.length <= tick) { movePieces(this.world); this.keep(); }
  }
  state(tick: number): PieceState { this.until(tick); return this.states[tick]!; }
  colliders(tick: number): readonly Collider[] {
    // nothing to replay for things without a clock
    if (!this.def.step) return this.shapes[0]!;
    this.until(tick);
    return this.shapes[tick]!;
  }
}

const cache = new Map<string, Recording>();

/** Shared by all pieces that are alike and in the same place, whatever their id: never read `piece.id` from it. */
export function record(piece: Piece): Recording {
  const { type, col, row, cols, rows, rot, params } = piece;
  const key = `${type}|${col}|${row}|${cols}|${rows}|${rot}|${JSON.stringify(params)}`;
  let found = cache.get(key);
  if (!found) {
    if (cache.size >= 240) cache.clear();
    cache.set(key, found = new Recording({ ...piece, id: 0, params: { ...params } }, pieceDef(type)));
  }
  return found;
}
