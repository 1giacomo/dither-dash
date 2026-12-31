import { PLAYER_H, PLAYER_W } from '../core/constants';
import { playerRect, touches } from '../core/geometry';
import type { Collider, PlayerState, Vec, View, World } from '../core/types';
import { noise } from '../design/glitch';
import { COLOR } from '../design/palette';
import { T } from '../design/theme';
import { isFrozen } from '../pieces/powers/act';

/**
 * Missed by a hair: sparks fly where the player just got past something deadly.
 * Only looks at the world, never changes it, and nothing depends on it.
 */

/** px between the player and the deadly shape that still count as a hair. */
const HAIR = 4;
/** Who comes back from this far away can miss it again. */
const AWAY = 10;
/** px per tick the player has to move. Standing next to something is no close call. */
const MOVING = 1;
/** Seconds until the same hazard counts again, and until any other one does. */
const SAME = 1.2, ANY = 0.25;

export interface Miss { x: number; y: number; vx: number; vy: number }

/** px between the player's box and the exact shape of a hazard. 0 = it kills, so edge to edge is a little more than that. */
export function gapTo(p: Readonly<PlayerState>, c: Collider): number {
  return touches(playerRect(p), c) ? 0 : Math.max(1e-6, distance(p, c));
}
function distance(p: Readonly<PlayerState>, c: Collider): number {
  if (!c.round) return Math.hypot(Math.max(c.x - p.x - PLAYER_W, 0, p.x - c.x - c.w), Math.max(c.y - p.y - PLAYER_H, 0, p.y - c.y - c.h));
  const rx = c.w / 2, ry = c.h / 2, { x, y } = nearestIn(p, c.x + rx, c.y + ry);
  const dx = x - c.x - rx, dy = y - c.y - ry;
  return Math.hypot(dx, dy) * (1 - 1 / Math.max(1, Math.hypot(dx / rx, dy / ry)));
}
/** The point of the player that is closest to (x, y). */
const nearestIn = (p: Readonly<PlayerState>, x: number, y: number): Vec =>
  ({ x: Math.max(p.x, Math.min(x, p.x + PLAYER_W)), y: Math.max(p.y, Math.min(y, p.y + PLAYER_H)) });

/** How it went with one hazard since the player was last far away from it. */
interface Pass { least: number; at: Miss; spent: boolean }

export class CloseCalls {
  private world: World | null = null;
  private tick = -1;
  private x = 0; private y = 0;
  private passes = new Map<number, Pass>();
  private missed = new Map<number, number>();
  private last = -Infinity;
  private sparks: { x: number; y: number; vx: number; vy: number; born: number; life: number; color: string }[] = [];
  private count = 0;

  /** Looks once per tick at most. Returns what was missed just now. `now`: seconds of play. */
  look(w: World, now: number): Miss | null {
    if (w !== this.world || w.tick < this.tick) this.forget(w);
    const p = w.player, ticks = w.tick - this.tick;
    if (!ticks) return null;
    const vx = (p.x - this.x) / ticks, vy = (p.y - this.y) / ticks, moving = Math.hypot(vx, vy) >= MOVING;
    this.tick = w.tick; this.x = p.x; this.y = p.y;
    // nothing that is frozen can hurt, so there is nothing to miss
    if (p.dead || p.finished || isFrozen(p)) { this.passes.clear(); return null; }

    let miss: Miss | null = null;
    for (const rt of w.pieces) {
      let gap = Infinity, shape: Collider | null = null;
      for (const c of rt.def.colliders(rt)) {
        if (c.kind !== 'hazard') continue;
        const g = gapTo(p, c);
        if (g < gap) { gap = g; shape = c; }
      }
      const { id } = rt.piece, pass = this.passes.get(id);
      if (shape && gap <= AWAY && (!pass || gap < pass.least)) {
        const at = nearestIn(p, shape.x + shape.w / 2, shape.y + shape.h / 2);
        // touched and still alive, thanks to a power-up: that was no miss. Nor is it one for somebody who stands there
        this.passes.set(id, { least: gap, at: { ...at, vx: vx * 60, vy: vy * 60 }, spent: !!pass?.spent || !gap || !moving });
        continue;
      }
      // further away than a moment ago, or switched off: that was as close as it got
      const over = !!pass && gap > pass.least + 0.5;
      if (pass && !pass.spent && over && pass.least <= HAIR && now - (this.missed.get(id) ?? -Infinity) >= SAME && now - this.last >= ANY) {
        this.missed.set(id, now);
        this.last = now;
        miss = pass.at;
      }
      if (pass && (over || !moving)) pass.spent = true;
      if (gap > AWAY) this.passes.delete(id);
    }
    return miss;
  }

  private forget(w: World): void {
    this.world = w;
    this.tick = w.tick - 1;
    this.x = w.player.x; this.y = w.player.y;
    this.passes.clear(); this.missed.clear();
    this.last = -Infinity;
  }

  /** Thrown off the way the player is going, like steel on stone. */
  private strike(m: Miss, now: number): void {
    const way = Math.atan2(m.vy, m.vx);
    for (let i = 0; i < 12; i++) {
      const id = this.count++, turn = way + (noise(id, 1) - 0.5) * 1.9, speed = 50 + noise(id, 2) * 130;
      this.sparks.push({ x: m.x, y: m.y, vx: Math.cos(turn) * speed, vy: Math.sin(turn) * speed, born: now, life: 0.16 + noise(id, 3) * 0.26, color: [COLOR.ink, COLOR.gold, COLOR.orange][i % 3]! });
    }
  }

  /** Once per picture, on top of the level. */
  draw(g: CanvasRenderingContext2D, w: World, view: View): void {
    const miss = this.look(w, view.time);
    if (miss && !view.calm) this.strike(miss, view.time);
    this.sparks = this.sparks.filter(s => view.time >= s.born && view.time < s.born + s.life);
    if (view.calm) return;
    for (const s of this.sparks) {
      const t = view.time - s.born, long = t / s.life < 0.5 ? 3 : 1.5, far = Math.hypot(s.vx, s.vy) || 1;
      const x = s.x + s.vx * t, y = s.y + s.vy * t + 160 * t * t;
      // a short streak with a dark end, to be seen in front of bright skies too
      g.fillStyle = T.outline;
      g.fillRect(Math.round(x - (s.vx / far) * (long + 1)), Math.round(y - (s.vy / far) * (long + 1)), 1, 1);
      g.fillStyle = s.color;
      for (let i = 0; i < long; i++) g.fillRect(Math.round(x - (s.vx / far) * i), Math.round(y - (s.vy / far) * i), 1, 1);
    }
  }
}
