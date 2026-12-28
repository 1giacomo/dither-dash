import { PLAYER_H as H, PLAYER_W as W, WIDTH } from '../core/constants';
import type { Collider, Contact, InputFrame, MoveResult, PlayerState, SimEvent, StepPlayer, Vec } from '../core/types';
import { BORDER, EPS, Near, NOTHING } from './near';
import { TUNING as T } from './tuning';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** Ways a solid can push the player. */
const LEFT = 0, RIGHT = 1, UP = 2, DOWN = 3;
/** A wall must be beside at least this many px of the player to be held or jumped off. */
const HOLD = 4;
/** Most px that something appearing on top of the player may push them away. */
const MAKE_ROOM = 24;

/**
 * One tick, in this order:
 *   1. ride    go along with what the player stands on, or holds on to
 *   2. settle  whatever moved into the player pushes them away, or crushes them
 *   3. steer   keys and forces change the sideways speed; move sideways
 *   4. follow or fall   keep the feet on the ground, or fly; move up or down
 *
 * Colliders arrive where they are at the end of the tick, and vx/vy tell where
 * they came from. So 1 and 2 catch up with them, and after that they stand still.
 *
 * `player.vx` is relative to the ground while standing (0 = standing still on a
 * moving platform) and relative to the level in the air.
 */
class Mover {
  private p!: PlayerState;
  private input!: InputFrame;
  private force!: Vec;
  /** Which way the keys point: -1, 0 or 1. */
  private key = 0;
  private dt = 0;
  private contacts!: Contact[];
  private events!: SimEvent[];
  private near = new Near();
  private all!: readonly Collider[];

  /** What the player stands on. */
  private ground: Collider | null = null;
  private groundPiece = NOTHING;
  private onGround = false;
  private wasOnGround = false;
  /** How fast the ground carries the player sideways. 0 in the air. */
  private surface = 0;
  /** Speed that riding or being pushed already took care of in this tick, so that it does not count twice. */
  private rodeX = 0;
  private rodeY = 0;
  private startX = 0;
  private startY = 0;
  /** The wall that findWall found, and how far away it is. */
  private wallIndex = NOTHING;
  private wallGap = 0;

  run(p: PlayerState, input: InputFrame, colliders: readonly Collider[], owners: readonly number[], force: Vec, dt: number): MoveResult {
    this.key = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.p = p; this.input = input; this.force = force; this.dt = dt;
    this.contacts = []; this.events = []; this.all = colliders;
    this.startX = p.x; this.startY = p.y;
    p.landed += dt;
    this.onGround = this.wasOnGround = p.grounded;
    this.groundPiece = p.groundPiece;
    this.ground = null;
    if (p.grounded) for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i]!;
      if (c.part === p.groundPart && owners[i] === p.groundPiece && c.kind !== 'hazard') { this.ground = c; break; }
    }
    const g = this.ground;
    this.surface = g ? g.vx + (g.belt ?? 0) : 0;
    this.rodeX = this.rodeY = 0;

    // Room for everything that can happen in a tick, so that only a few colliders need checking
    const speed = Math.abs(p.vx) + Math.abs(p.vy) + T.jump + (Math.abs(force.x) + Math.abs(force.y)) * dt
      + (g ? Math.abs(g.vx) + Math.abs(g.vy) + Math.abs(g.belt ?? 0) : 0);
    this.near.collect(p.x, p.y, 2 * MAKE_ROOM + speed * dt, dt, colliders, owners);

    if (this.onGround) this.ride();
    else if (p.sliding) this.rideWall();
    if (this.settle()) {
      this.act();
      this.feelWalls();
    } else {
      p.dead = true;
      this.events.push({ type: 'die', cause: 'crush', x: p.x, y: p.y });
    }
    p.x = clamp(p.x, 0, WIDTH - W);
    p.grounded = this.onGround;
    return { contacts: this.contacts, events: this.events };
  }

  // ── 1. Ride ─────────────────────────────────────────────────────────────

  private ride(): void {
    const { p, near, ground: g, dt } = this;
    if (!g) return;
    this.remember(g);
    const dy = g.y - H - p.y;
    // it did not move there, it jumped: nothing to hold on to
    if (Math.abs(dy) > Math.abs(g.vy) * dt + T.stair) { this.ground = null; this.surface = 0; return; }
    // Boxes of the same piece move along, so they are never in the way. If a ceiling
    // is, the ground ends up inside the player, and settling decides what that means
    const own = this.groundPiece || NOTHING;
    if (dy > 0) p.y += near.sweepY(p.x, p.y, dy, this.input.down, own);
    else if (dy < 0) this.rise(dy, own);
    if (this.surface) this.slide(this.surface * dt, own);
    this.rodeX = this.surface;
    this.rodeY = g.vy;
  }

  /** The same for a wall one slides down: stay at it, wherever it goes. */
  private rideWall(): void {
    const { p, near, dt } = this;
    for (let i = 0; i < near.n; i++) {
      const c = near.box[i]!, before = c.y - c.vy * dt;
      if (c.kind !== 'solid' || Math.min(p.y + H, before + c.h) - Math.max(p.y, before) < HOLD) continue;
      if (Math.abs((p.wall > 0 ? c.x - W : c.x + c.w) - c.vx * dt - p.x) > 0.05) continue;
      this.remember(c);
      const own = near.piece[i] || NOTHING, dy = c.vy * dt;
      if (dy > 0) p.y += near.sweepY(p.x, p.y, dy, this.input.down, own);
      else if (dy < 0) this.rise(dy, own);
      if (c.vx) this.slide(c.vx * dt, own);
      this.rodeX = c.vx;
      this.rodeY = c.vy;
      return;
    }
  }

  /** The speed of what carries the player, also for a moment after it has stopped. */
  private remember(c: Collider): void {
    const { p } = this;
    if (c.vx || c.vy) { p.liftX = c.vx; p.liftY = c.vy; p.lift = T.liftKeep; return; }
    p.lift = Math.max(0, p.lift - this.dt);
    if (!p.lift) p.liftX = p.liftY = 0;
  }

  // ── 2. Settle ───────────────────────────────────────────────────────────

  /** Get out of everything solid. False = there is no way out. */
  private settle(): boolean {
    const { p, near } = this;
    let landed = false;
    for (let round = 0; ; round++) {
      const i = near.overlapping(p.x, p.y);
      if (i === NOTHING) break;
      if (round === 16) return false;
      const way = this.pushedBy(i);
      if (way === NOTHING) return false;
      if (way === UP && !this.onGround) landed = true;
    }
    // One-way platforms coming up lift a player whose feet were above them
    if (!this.input.down) for (let i = 0; i < near.n; i++) {
      const c = near.box[i]!;
      if (c.kind !== 'oneway' || !near.above[i] || p.y + H - c.y <= EPS || (!this.onGround && p.vy < c.vy)) continue;
      if (c.x >= p.x + W - EPS || c.x + c.w <= p.x + EPS || !near.free(p.x, c.y - H)) continue;
      p.y = c.y - H;
      if (!this.onGround) landed = true;
    }
    if (landed) {
      const i = this.support(false);
      if (i !== NOTHING) this.stand(i);
    }
    return true;
  }

  /** Solid `i` is inside the player. Returns which way it pushed them, or NOTHING if it could not. */
  private pushedBy(i: number): number {
    const { p, near, dt } = this, c = near.box[i]!;
    const left = p.x + W - c.x, right = c.x + c.w - p.x, up = p.y + H - c.y, down = c.y + c.h - p.y;
    if (up <= this.step(i) && (this.onGround || p.vy >= c.vy) && this.push(i, UP, up)) return UP;

    // How far it came towards the player since the last tick tells which side hit first
    const dx = c.vx * dt - (p.x - this.startX), dy = c.vy * dt - (p.y - this.startY);
    let costLeft = cost(left, -dx), costRight = cost(right, dx), costUp = cost(up, -dy), costDown = cost(down, dy);
    const expected = Math.min(costLeft, costRight, costUp, costDown) < UNLIKELY;
    for (let tries = 0; tries < 4; tries++) {
      const least = Math.min(costLeft, costRight, costUp, costDown);
      const way = least === costLeft ? LEFT : least === costRight ? RIGHT : least === costUp ? UP : DOWN;
      const far = way === LEFT ? left : way === RIGHT ? right : way === UP ? up : down;
      // the obvious way, or else slip out if only a corner was caught, or make room if it came from nowhere
      if (far <= (expected ? (tries ? T.corner : Infinity) : MAKE_ROOM) && this.push(i, way, far)) return way;
      if (way === LEFT) costLeft = Infinity;
      else if (way === RIGHT) costRight = Infinity;
      else if (way === UP) costUp = Infinity;
      else costDown = Infinity;
    }
    return NOTHING;
  }

  /** Move the player out of solid `i`. All or nothing. */
  private push(i: number, way: number, far: number): boolean {
    const { p, near } = this, c = near.box[i]!, x = p.x, y = p.y;
    near.pusher = i;
    const done = way === LEFT ? this.slide(-far)
      : way === RIGHT ? this.slide(far)
      : way === UP ? this.rise(-far)
      : Math.abs(near.sweepY(x, y, far, true) - far) <= EPS;
    near.pusher = NOTHING;
    if (!done) { p.x = x; p.y = y; return false; }

    if (way === LEFT || way === RIGHT) {
      const speed = c.vx - this.surface;
      if (way === LEFT ? p.vx > speed : p.vx < speed) { p.vx = speed; this.rodeX = c.vx; }
      this.touch(i, way === LEFT ? 'right' : 'left');
    } else if (way === DOWN) {
      p.y += far;
      if (this.onGround) this.leave(0);
      if (p.vy < c.vy) p.vy = this.rodeY = c.vy;
      p.jumping = false;
      this.touch(i, 'top');
    }
    return true;
  }

  // ── 3. Steer ────────────────────────────────────────────────────────────

  private act(): void {
    const { p, input, near, force, dt } = this;
    this.readKey();
    let dir = this.want();
    if (dir * p.kick <= 0 && dir) p.facing = dir as 1 | -1; // steering back after a wall jump still looks away
    p.running = input.run && dir !== 0;

    // Jumping, with a little forgiveness on both sides
    const pressed = input.jump && !p.jumpHeld;
    p.jumpHeld = input.jump;
    p.buffer = pressed ? (p.leap ? T.leapBuffer : T.buffer) : Math.max(0, p.buffer - dt);
    p.coyote = this.onGround ? T.coyote : Math.max(0, p.coyote - dt);
    p.kick = fade(p.kick, dt);
    if (p.buffer > 0) {
      if (p.coyote > 0) this.jump();
      else this.wallJump();
      dir = this.want();
    }

    this.steer(dir);
    if (p.bumpTime > 0) {
      p.bumpTime = Math.max(0, p.bumpTime - dt);
      if (this.onGround || p.bump * dir <= 0) p.bumpTime = 0;
      else if (near.free(p.x + dir, p.y)) { // past the wall: as if it had never been there
        if (Math.abs(p.vx) < Math.abs(p.bump)) p.vx = p.bump;
        p.bumpTime = 0;
      }
    }
    const dx = (p.vx + this.surface - this.rodeX) * dt;
    if (dx && !this.slide(dx)) this.stopAtWall(dx > 0);

    if (this.onGround && T.gravity + force.y < 0) this.leave(this.ground?.vy ?? 0); // lifted off by a fan
    if (this.onGround) {
      const i = this.support(true);
      if (i !== NOTHING) { this.stand(i); return; }
      const dropping = input.down && this.ground?.kind === 'oneway';
      this.leave((this.ground?.vy ?? 0) + (dropping ? T.drop : 0));
      if (dropping) p.coyote = 0;
    }
    this.fall(dir);
  }

  private jump(): void {
    const { p, input, key: dir } = this;
    let up = 0;
    if (this.onGround) {
      // The platform gives its speed to the jump, also if it has only just stopped
      const { liftX, liftY } = p;
      const missing = liftX - (this.ground?.vx ?? 0);
      this.leave(0);
      p.vx += missing;
      p.liftX = liftX;
      up = clamp(liftY, -T.maxLift, 0);
    }
    // and leaps a little where the player wants to go
    const top = (input.run ? T.run : T.walk) + T.jumpPush, ahead = (p.vx - p.liftX) * dir;
    if (dir && ahead < top) p.vx += dir * Math.min(T.jumpPush, top - ahead);
    this.launch(up - T.jump);
    this.events.push({ type: 'jump', x: p.x, y: p.y });
  }

  /** Up and away from a wall, if there is one or was one a moment ago. */
  private wallJump(): void {
    const { p, input, key, near } = this;
    let side = this.findWall(this.want());
    const wall = side ? near.box[this.wallIndex]! : null;
    if (!side) side = Math.sign(p.wallCoyote) as -1 | 0 | 1;
    if (!side) return;
    if (!p.sliding && p.vy > 0) {
      // About to land: then the press was meant for the ground, and is remembered until then
      near.sweepY(p.x, p.y, 2 + p.vy * 0.05, input.down);
      if (near.hit !== NOTHING) return;
    }
    if (wall && !p.sliding) { p.liftX = wall.vx; p.liftY = wall.vy; }
    if (p.liftX * side > 0) p.liftX = 0; // a wall that moves away does not hold anybody back
    // Whoever still holds the key towards this wall wants to climb it, unless they came from the other one
    const across = key !== side || p.cling * side > 0 || p.leap * side > 0;
    p.vx = p.liftX - side * (input.run ? T.wallJumpRunX : T.wallJumpX);
    // whoever is already faster, from a trampoline for example, stays faster
    this.launch(Math.min(p.vy, clamp(p.liftY, -T.maxLift, 0) - T.wallJumpY));
    p.kick = side * T.kickTime;
    p.leapTime = -side * T.lateSwap;
    p.stale = key === side ? side : 0;
    if (across && this.aimAcross(0)) p.vx = p.leap;
    p.facing = -side as 1 | -1;
    this.events.push({ type: 'walljump', wall: side, x: p.x, y: p.y });
  }

  private launch(vy: number): void {
    const { p } = this;
    p.boost = Math.max(0, p.vy - vy);
    p.vy = vy;
    p.buffer = p.coyote = p.wallCoyote = p.bumpTime = p.liftY = 0;
    p.jumping = true;
    p.sliding = false;
    p.wall = 0;
    this.endLeap();
  }

  /** Keys, friction and forces change the sideways speed. */
  private steer(dir: number): void {
    const { p, input, dt, onGround, ground } = this;
    const top = p.leap ? Math.abs(p.leap) : input.run ? T.run : T.walk, speed = Math.abs(p.vx), turning = p.vx * dir < 0;
    let force = this.force.x, lo = dir * top, hi = lo, rate: number;
    if (onGround) {
      const grip = ground?.grip ?? 1;
      rate = grip * (!dir ? T.groundStop : turning ? T.groundTurn : speed < top ? T.groundAccel : T.groundDrag);
      if (!dir && Math.abs(force) < T.standFirm * grip) force = 0;
    } else {
      // Speed taken over from a moving platform is kept, or a jump on it would land behind it
      const drift = p.liftX;
      if (!dir) { lo = Math.min(0, drift); hi = Math.max(0, drift); }
      else if (drift * dir > 0 && !p.leap) lo = hi = lo + drift;
      rate = !dir ? (speed > T.run + Math.abs(drift) ? T.airDrag : T.airStop)
        : turning ? T.airTurn : speed < Math.abs(lo) ? T.airAccel : T.airDrag;
      // Just after a wall jump the leap away from the wall comes first
      if (p.kick) rate = !dir ? 0 : turning && dir * p.kick > 0 ? T.kickSteer : rate;
    }
    // The force always counts in full. The legs then work towards the range from lo to hi,
    // which is wider where the wind blows: they let it carry the player, up to a point.
    if (onGround || force * dir >= 0) {
      const reach = force * (onGround ? T.wade : T.windTime);
      if (reach > 0) hi += reach; else lo += reach;
    }
    const v = p.vx + force * dt;
    p.vx = v < lo ? Math.min(v + rate * dt, lo) : v > hi ? Math.max(v - rate * dt, hi) : v;
  }

  private stopAtWall(rightwards: boolean): void {
    const { p, near } = this, wall = near.hit;
    if (wall === BORDER || wall === NOTHING) { p.vx = 0; return; }
    if (!this.onGround && Math.abs(p.vx) > T.walk / 2) { p.bump = p.vx; p.bumpTime = T.bumpKeep; }
    // a wall that moves away lets the player follow at its speed
    const away = near.box[wall]!.vx - this.surface;
    p.vx = rightwards ? Math.min(p.vx, Math.max(0, away)) : Math.max(p.vx, Math.min(0, away));
    for (let i = 0; i < near.n; i++) {
      const c = near.box[i]!;
      if (c.kind !== 'solid' || c.y >= p.y + H - EPS || c.y + c.h <= p.y + EPS) continue;
      if (Math.abs(rightwards ? c.x - p.x - W : p.x - c.x - c.w) <= EPS) this.touch(i, rightwards ? 'right' : 'left');
    }
  }

  // ── 4. Follow or fall ───────────────────────────────────────────────────

  /** The highest thing under the feet. `reach`: also what is only a small step up or down. */
  private support(reach: boolean): number {
    const { p, near } = this, feet = p.y + H;
    let best = NOTHING, top = Infinity, width = 0, springy = false;
    for (let i = 0; i < near.n; i++) {
      const c = near.box[i]!;
      if (c.kind === 'oneway' && this.input.down) continue;
      const wide = Math.min(p.x + W, c.x + c.w) - Math.max(p.x, c.x);
      const gap = c.y - feet, most = reach ? this.step(i) + EPS : EPS;
      if (wide <= EPS || Math.abs(gap) > most || c.y > top + EPS) continue;
      if (gap < -EPS && !near.free(p.x, c.y - H)) continue;
      // at the same height: springs first, then what carries most of the player
      const spring = !!c.bounce;
      if (c.y >= top - EPS && (spring === springy ? wide <= width + EPS : springy)) continue;
      best = i; top = c.y; width = wide; springy = spring;
    }
    return best;
  }

  /** Put the feet on collider `i`. */
  private stand(i: number): void {
    const { p, near } = this, c = near.box[i]!;
    p.y = c.y - H;
    for (let k = 0; k < near.n; k++) {
      const o = near.box[k]!;
      if (Math.abs(o.y - c.y) > EPS || (o.kind === 'oneway' && this.input.down)) continue;
      if (Math.min(p.x + W, o.x + o.w) - Math.max(p.x, o.x) > EPS) this.touch(k, 'bottom');
    }
    p.jumping = false;
    if (c.bounce) {
      // always from the exact top and at the exact speed, so always equally high
      if (this.onGround) this.leave(0);
      p.vy = Math.min(0, c.vy) - c.bounce;
      p.coyote = 0;
      this.events.push({ type: 'bounce', x: p.x, y: p.y });
      return;
    }
    if (!this.wasOnGround) {
      this.events.push({ type: 'land', x: p.x, y: p.y });
      p.landed = 0;
      p.liftX = c.vx; p.liftY = c.vy; p.lift = T.liftKeep;
    }
    const surface = c.vx + (c.belt ?? 0);
    p.vx += this.surface - surface;
    p.vy = 0;
    p.groundPiece = this.groundPiece = near.piece[i]!;
    p.groundPart = c.part;
    this.ground = c;
    this.surface = surface;
    this.onGround = this.wasOnGround = true;
  }

  /** Into the air, keeping the speed of the ground. */
  private leave(vy: number): void {
    this.p.vx += this.surface;
    this.p.vy = vy;
    this.p.liftX = this.ground?.vx ?? 0;
    this.surface = 0;
    this.onGround = false;
  }

  private fall(dir: number): void {
    const { p, input, near, dt } = this;
    if (p.jumping && !input.jump && p.vy < 0) { p.vy = Math.min(p.vy * (p.leap || p.cling ? T.leapCut : T.jumpCut), p.vy + p.boost); p.jumping = false; }
    const pull = input.jump && Math.abs(p.vy) < T.hang ? T.hangGravity : p.vy > 0 ? T.fallGravity : 1;
    let vy = Math.min(p.vy + (T.gravity * pull + this.force.y) * dt, T.maxFall);
    p.sliding = false;
    if (dir && this.findWall(dir) === dir && this.wallGap <= 0.05) {
      const wall = near.box[this.wallIndex]!;
      if (vy > wall.vy) {
        p.sliding = true;
        const most = wall.vy + Math.min(T.maxFall, (input.down ? T.wallSlideFast : input.jump ? T.wallSlideHeld : T.wallSlide) / (wall.grip ?? 1));
        if (vy > most) vy = Math.max(most, p.vy - T.wallBrake * dt);
      }
    }
    const dy = ((p.vy + vy) / 2 - this.rodeY) * dt; // the mean speed makes arcs exact, whatever dt is
    p.vy = vy;
    if (vy >= 0) p.jumping = false;

    if (dy < 0) {
      if (this.rise(dy)) return;
      const top = near.hit;
      p.vy = Math.max(0, near.box[top]!.vy);
      p.jumping = false;
      for (let i = 0; i < near.n; i++) {
        const c = near.box[i]!;
        if (c.kind === 'solid' && Math.abs(c.y + c.h - p.y) <= EPS && c.x < p.x + W - EPS && c.x + c.w > p.x + EPS) this.touch(i, 'top');
      }
    } else if (dy > 0) {
      p.y += near.sweepY(p.x, p.y, dy, input.down);
      if (near.hit === NOTHING) return;
      const i = this.support(false);
      if (i === NOTHING) return;
      this.stand(i);
      if (this.onGround && p.buffer > 0) this.jump(); // pressed a little early: off again at once
    }
  }

  // ── Walls ───────────────────────────────────────────────────────────────

  /** Which side has a solid wall within reach of a jump? See wallIndex and wallGap for more about it. */
  private findWall(dir: number): -1 | 0 | 1 {
    const { p, near } = this;
    let found: -1 | 0 | 1 = 0;
    this.wallGap = T.wallReach + EPS;
    for (let i = 0; i < near.n; i++) {
      const c = near.box[i]!;
      if (c.kind !== 'solid' || Math.min(p.y + H, c.y + c.h) - Math.max(p.y, c.y) < HOLD) continue;
      const side = c.x + c.w / 2 > p.x + W / 2 ? 1 : -1, gap = side > 0 ? c.x - p.x - W : p.x - c.x - c.w;
      if (gap < -EPS || gap > this.wallGap + EPS) continue;
      if (p.kick * side > 0 && p.vx * side < 0) continue; // on the way away from it
      if (gap > this.wallGap - EPS && found && side !== dir) continue; // equally near: the one pressed against
      found = side;
      this.wallGap = Math.max(0, gap);
      this.wallIndex = i;
    }
    return found;
  }

  /** At the end of the tick: what is there to hold on to, and was a jump pressed on the way here? */
  private feelWalls(): void {
    const { p } = this;
    if (this.onGround) { p.wall = 0; p.sliding = false; p.wallCoyote = p.kick = 0; this.endLeap(); return; }
    p.wall = this.findWall(this.want());
    if (p.leap * p.wall > 0 && this.wallGap <= 0.05) { p.cling ||= p.wall * T.cling; p.leap = p.leapTime = 0; } // arrived
    if (!p.leap && p.cling * p.wall <= 0) p.cling = 0;
    if (!p.wall) p.sliding = false;
    p.wallCoyote = p.wall ? p.wall * T.wallCoyote : fade(p.wallCoyote, this.dt);
    if (p.buffer > 0 && p.coyote <= 0) this.wallJump();
  }

  // ── From wall to wall ───────────────────────────────────────────────────
  // Like in the Super Mario games, jump alone is enough to climb between two walls:
  // the leap carries the player over, and the other wall catches them. A key that is
  // still held from before doesn't disturb that, but any new press counts at once.

  /** Where the player wants to go: a leap or the wall that caught them stands in for a key. */
  private want(): number {
    const { p, key } = this;
    return (p.leap || p.cling) && (!key || key === p.stale) ? Math.sign(p.leap || p.cling) : key;
  }

  /** Notice fresh presses, and let the time of leaps and walls run out. */
  private readKey(): void {
    const { p, key, dt } = this;
    p.leapTime = fade(p.leapTime, dt);
    if (!p.leapTime && p.leap) p.leap = p.cling = 0;
    if (p.cling && !p.leap && key && key === p.stale) p.cling = fade(p.cling, dt); // the old key pulls away from this wall
    if (key === p.stale) return;
    const late = p.stale && p.leapTime && !p.leap;
    p.stale = 0;
    if (key * (p.leap || p.cling) < 0) {
      // Fingers are often a little ahead of the character: turning back just before touching
      // the wall belongs to the jump off it. Otherwise a new press counts at once
      const soon = p.leap && Math.abs(p.leapTime) - T.leapSlack < T.turnEarly;
      if (soon) { p.stale = key as 1 | -1; p.cling = Math.sign(p.leap) * T.clingEarly; }
      else p.leap = p.cling = 0;
    }
    if (late) this.aimAcross(T.lateSwap - Math.abs(p.leapTime));
  }

  private endLeap(): void {
    const { p } = this;
    p.leap = p.leapTime = p.stale = p.cling = 0;
  }

  /**
   * After a wall jump `since` seconds ago: is there another wall to leap to, with nothing
   * deadly on the way? Then set the speed that gets there near the top of the arc.
   */
  private aimAcross(since: number): boolean {
    const { p, input } = this, way = Math.sign(p.leapTime), base = input.run ? T.wallJumpRunX : T.wallJumpX;
    // The wall has to be there for a full jump as well as for a very short one
    let high = Infinity, low = Infinity, wall: Collider | null = null, time = 0, rise = 0;
    for (const c of this.all) {
      const gap = way > 0 ? c.x - p.x - W : p.x - c.x - c.w;
      if (c.kind !== 'solid' || gap < T.leapNear - since * base || gap > T.leapFar || gap > Math.min(high, low) + 2) continue;
      const t = clamp(gap / base, Math.max(T.leapMin - since, 0.05), Math.max(T.leapMax - since, 0.1));
      const up = Math.max(0, -p.vy * t - (T.gravity * t * t) / 2);
      if (Math.min(p.y - up + H, c.y + c.h) - Math.max(p.y - up, c.y) >= HOLD && gap < high) { high = gap; wall = c; time = t; rise = up; }
      if (Math.min(p.y + H, c.y + c.h) - Math.max(p.y, c.y) >= HOLD && gap < low) low = gap;
    }
    if (!wall || Math.abs(high - low) > 2) return false;
    const from = way > 0 ? p.x : p.x - high;
    for (const c of this.all) {
      if (c.kind === 'hazard' && c.x < from + W + high && c.x + c.w > from && c.y < p.y + H + 4 && c.y + c.h > p.y - rise - 4) return false;
    }
    p.leap = way * Math.max(T.walk / 4, high / time + wall.vx * way);
    p.leapTime = way * (time + (since ? T.lateSlack : T.leapSlack));
    return true;
  }

  // ── Moving ──────────────────────────────────────────────────────────────

  /** How high a step onto collider `i` may be without stopping the player. */
  private step(i: number): number {
    const piece = this.near.piece[i]!;
    return this.onGround && piece !== 0 && piece === this.groundPiece ? T.stair : T.lip;
  }

  /** Sideways, up small steps. False = something is in the way, see near.hit. */
  private slide(dx: number, skip = NOTHING): boolean {
    const { p, near } = this;
    let rest = dx;
    for (let steps = 0; ; steps++) {
      const moved = near.sweepX(p.x, p.y, rest, skip);
      p.x += moved;
      rest -= moved;
      const i = near.hit;
      if (i === NOTHING || Math.abs(rest) <= EPS) return true;
      if (i === BORDER || steps === 4) return false;
      const y = near.box[i]!.y - H, up = p.y - y;
      if (up <= 0 || up > this.step(i)) return false;
      // room above, and room to actually get onto it?
      if (!near.free(p.x, y) || !near.free(p.x + clamp(rest, -1, 1), y)) return false;
      p.y = y;
    }
  }

  /** Upwards (dy < 0), slipping around the edge of a ceiling. False = bumped the head, see near.hit. */
  private rise(dy: number, skip = NOTHING): boolean {
    const { p, near } = this, moved = near.sweepY(p.x, p.y, dy, true, skip), i = near.hit;
    p.y += moved;
    const rest = dy - moved;
    if (i === NOTHING || rest >= -EPS) return true;
    const c = near.box[i]!, right = c.x + c.w - p.x, left = c.x - W - p.x; // to its right side, or to its left
    const first = right < -left ? right : left, second = first === right ? left : right;
    if (this.slip(first, rest) || this.slip(second, rest)) return true;
    near.hit = i;
    return false;
  }

  private slip(dx: number, dy: number): boolean {
    const { p, near } = this;
    if (Math.abs(dx) > T.corner || !near.free(p.x + dx, p.y + dy)) return false;
    if (Math.abs(near.sweepX(p.x, p.y, dx) - dx) > EPS) return false;
    p.x += dx;
    p.y += dy;
    return true;
  }

  /** Report a contact, but only once per collider and side. */
  private touch(i: number, side: Contact['side']): void {
    const piece = this.near.piece[i]!, part = this.near.box[i]!.part;
    for (const c of this.contacts) if (c.piece === piece && c.part === part && c.side === side) return;
    this.contacts.push({ piece, part, side });
  }
}

/** Counts down to 0 from either side. */
const fade = (time: number, dt: number): number => (time > 0 ? Math.max(0, time - dt) : Math.min(0, time + dt));

/** Added to pushes that the movement of a collider can't explain. */
const UNLIKELY = 1000;

/** How late in the tick the overlap on this side began. The side that began last is the one that was hit. */
function cost(deep: number, came: number): number {
  const towards = Math.max(0, came);
  return deep <= towards + 1 ? deep / (towards + EPS) : UNLIKELY + deep;
}

const mover = new Mover();

/** Moves the player one tick. The only state is in `player`, so copies of a world can be stepped in any order. */
export const stepPlayer: StepPlayer = (player, input, colliders, owners, force, dt) =>
  mover.run(player, input, colliders, owners, force, dt);
