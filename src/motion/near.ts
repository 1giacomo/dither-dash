import { PLAYER_H as H, PLAYER_W as W, WIDTH } from '../core/constants';
import type { Collider } from '../core/types';

/** Overlaps smaller than this are rounding errors, not touches. */
export const EPS = 0.01;

/** Values of `hit` that are not a collider. */
export const NOTHING = -1, BORDER = -2;

/**
 * The few colliders close enough to matter in this tick, and the questions the
 * controller asks about them. Positions are the player's top-left corner.
 *
 * Sweeps look at the whole way, not only at its end, so nothing is too fast or
 * too thin to be hit. A solid that already overlaps the player never blocks a
 * sweep: that is what `overlapping` is for.
 *
 * One instance is reused for every tick, so asking costs no memory.
 */
export class Near {
  n = 0;
  readonly box: Collider[] = [];
  /** Which piece each one belongs to. */
  readonly piece: number[] = [];
  /** Were the player's feet above its top when the tick began? Only then does a one-way platform catch them. */
  readonly above: boolean[] = [];
  /** What stopped the last sweep: an index, NOTHING or BORDER. */
  hit = NOTHING;
  /** The solid that is pushing right now. The player is still inside it, so `free` must not count it. */
  pusher = NOTHING;

  collect(x: number, y: number, margin: number, dt: number, colliders: readonly Collider[], owners: readonly number[]): void {
    const left = x - margin, right = x + W + margin, top = y - margin, bottom = y + H + margin;
    let n = 0;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]!;
      if (c.x > right || c.y > bottom || c.x + c.w < left || c.y + c.h < top || c.kind === 'hazard') continue;
      this.box[n] = c;
      this.above[n] = c.y - c.vy * dt >= y + H - 0.1;
      this.piece[n++] = owners[i]!;
    }
    this.n = n;
  }

  /** How much of `dx` is free. `skip`: a piece to ignore. */
  sweepX(x: number, y: number, dx: number, skip = NOTHING): number {
    this.hit = NOTHING;
    const top = y + EPS, bottom = y + H - EPS, rightwards = dx > 0, edge = rightwards ? x + W : x;
    let room = Math.abs(dx);
    for (let i = 0; i < this.n; i++) {
      const c = this.box[i]!;
      if (c.kind !== 'solid' || c.y >= bottom || c.y + c.h <= top || this.piece[i] === skip) continue;
      const gap = rightwards ? c.x - edge : edge - (c.x + c.w);
      if (gap >= -EPS && gap < room) { room = Math.max(0, gap); this.hit = i; }
    }
    const gap = rightwards ? WIDTH - edge : edge;
    if (gap < room) { room = Math.max(0, gap); this.hit = BORDER; }
    return rightwards ? room : -room;
  }

  /** How much of `dy` is free. One-way platforms stop a fall, unless `drop`. */
  sweepY(x: number, y: number, dy: number, drop: boolean, skip = NOTHING): number {
    this.hit = NOTHING;
    const left = x + EPS, right = x + W - EPS, downwards = dy > 0, edge = downwards ? y + H : y;
    const oneways = downwards && !drop;
    let room = Math.abs(dy);
    for (let i = 0; i < this.n; i++) {
      const c = this.box[i]!;
      if ((c.kind !== 'solid' && !(oneways && this.above[i])) || c.x >= right || c.x + c.w <= left || this.piece[i] === skip) continue;
      const gap = downwards ? c.y - edge : edge - (c.y + c.h);
      if (gap >= -EPS && gap < room) { room = Math.max(0, gap); this.hit = i; }
    }
    return downwards ? room : -room;
  }

  /** The first solid that the player would be inside of here, or NOTHING. */
  overlapping(x: number, y: number): number {
    const left = x + EPS, right = x + W - EPS, top = y + EPS, bottom = y + H - EPS;
    for (let i = 0; i < this.n; i++) {
      const c = this.box[i]!;
      if (c.kind === 'solid' && c.x < right && c.x + c.w > left && c.y < bottom && c.y + c.h > top && i !== this.pusher) return i;
    }
    return NOTHING;
  }

  free(x: number, y: number): boolean {
    return x >= -EPS && x <= WIDTH - W + EPS && this.overlapping(x, y) === NOTHING;
  }
}
