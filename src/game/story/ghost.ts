import type { InputFrame, Level, PlayerState, Vec, World } from '../../core/types';
import { unpack } from '../../generator/tape';
import { createWorld, stepWorld } from '../../sim/world';
import type { Run } from './stage';

/** Where the middle of a way is looked for, as shares of its length. Whoever goes another way first may join in later. */
const HALF = 0.5, LATE = 0.85;
/** From here on it is watched where you are, so that nobody is halfway a few steps too early. */
const EARLY = 0.35;
/** px between you and the ghost's way at which you are on it. */
const NEAR = 28;
/** You have to have come this far yourself, as a share of the ghost's way: some ways pass by their own start again. */
const COME = 0.35;

/** The best run, played again in a world of its own next to yours. */
export class Ghost {
  private readonly inputs: readonly InputFrame[];
  private world: World;
  /** Where it goes, one point per tick, and px travelled until then. */
  readonly path: Vec[] = [];
  private readonly far: number[] = [];

  private constructor(private level: Level, run: Run) {
    this.inputs = unpack(run.keys ?? []);
    this.world = createWorld(level);
  }

  /** null when these keys no longer win in exactly this time: the level or the movement has changed since. */
  static of(level: Level, run: Run | null): Ghost | null {
    if (!run?.keys) return null;
    const ghost = new Ghost(level, run), w = createWorld(level);
    let far = 0, x = w.player.x, y = w.player.y;
    ghost.path.push({ x, y }); ghost.far.push(0);
    for (const input of ghost.inputs) {
      stepWorld(w, input);
      const p = w.player;
      far += Math.hypot(p.x - x, p.y - y);
      ({ x, y } = p);
      ghost.path.push({ x, y }); ghost.far.push(far);
      if (p.dead || p.finished) break;
    }
    return w.player.finished && w.tick === run.ticks ? ghost : null;
  }

  get ticks(): number { return this.path.length - 1; }
  /** Where it is at this tick of yours. null once it has arrived. */
  at(tick: number): Readonly<PlayerState> | null {
    if (tick < this.world.tick) this.world = createWorld(this.level);
    if (tick >= this.ticks) return null;
    while (this.world.tick < tick) stepWorld(this.world, this.inputs[this.world.tick]!);
    return this.world.player;
  }

  /**
   * Halfway through: ticks you are behind it, negative = ahead. null while you
   * are not there yet, or nowhere near its way. `come`: px you have travelled.
   */
  behind(tick: number, me: Vec, come: number): number | null {
    const all = this.far[this.ticks]!;
    if (come < all * COME) return null;
    let near = NEAR, then = -1;
    for (let t = 0; t <= this.ticks; t++) {
      const share = this.far[t]! / all;
      if (share < EARLY || share > LATE) continue;
      const d = Math.hypot(this.path[t]!.x - me.x, this.path[t]!.y - me.y);
      if (d < near) { near = d; then = t; }
    }
    return then < 0 || this.far[then]! < all * HALF ? null : tick - then;
  }
}
