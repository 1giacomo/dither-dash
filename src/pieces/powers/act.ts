import { PLAYER_H, PLAYER_W, STEP, WIDTH } from '../../core/constants';
import { overlaps, playerRect, touches } from '../../core/geometry';
import type { Collider, InputFrame, PlayerState, SimEvent, Vec, World } from '../../core/types';
import { stepPlayer } from '../../motion/step-player';
import { TUNING as T } from '../../motion/tuning';
import { AIR_JUMP, BLINK, DASH, FREEZE, GLIDER, JETPACK, SHIELD, SLOW } from './kinds';

/**
 * What power-ups do. All of it happens around the normal movement, never inside
 * it: before the player moves, a power-up may change their speed or push them.
 * Whoever doesn't use it moves exactly as if they had never picked it up.
 */
export const POWER = {
  rise: 125,            // px/s, how fast the jetpack climbs
  thrust: 1500,         // px/s², how quickly it gets there
  ceiling: 8,           // px, it goes no higher than this
  glide: 50,            // px/s, falling with the glider
  brake: 2600,          // px/s², how quickly it catches the player
  dash: 340,            // px/s
  dashTime: 0.15,       // s, so a dash goes about 3 tiles
  blink: 64,            // px, 4 tiles
  blinkLeast: 12,       // px, no blink for less than this
  landing: 0.05,        // s before landing in which a jump is meant for the ground
  grace: 0.9,           // s to get away after the shield took a hit, or a freeze is over
  slow: 0.5,            // how fast everything runs in slow motion
} as const;

export const isFrozen = (p: Readonly<PlayerState>): boolean => p.power === FREEZE;
/** How fast the clock on the wall should drive the game. For the game loop only: the simulation doesn't know. */
export const timeScale = (p: Readonly<PlayerState>): number => (p.power === SLOW && !p.dead && !p.finished ? POWER.slow : 1);

/** Everything a power-up of this kind starts with. */
export function give(p: PlayerState, power: number, amount: number): void {
  // whoever stands in the middle of a saw when it thaws gets time to leave
  if (isFrozen(p) && power !== FREEZE) p.safe = Math.max(p.safe, POWER.grace);
  p.power = power;
  p.powerLeft = p.powerFull = amount;
  p.powerOn = false;
  p.dash = 0;
}

function lose(p: PlayerState, events: SimEvent[]): void {
  events.push({ type: 'power', what: 'end', power: p.power, x: p.x, y: p.y });
  give(p, 0, 0);
}

const REST: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
/** px: nobody gets to a wall further away than this before a remembered jump is forgotten. */
const REACH = 64;

const keyOf = (input: InputFrame): number => (input.right ? 1 : 0) - (input.left ? 1 : 0);

/** The force that makes `vy` the player's speed after this tick: gravity as the movement works it out, and what is missing. */
const towards = (p: Readonly<PlayerState>, vy: number, jump: boolean): number =>
  (vy - p.vy) / STEP - T.gravity * (jump && Math.abs(p.vy) < T.hang ? T.hangGravity : p.vy > 0 ? T.fallGravity : 1);

/** Would jump, pressed right now, reach the power-up? Ground, walls and gadgets come first. */
export function canUse(w: World, colliders: readonly Collider[], input: InputFrame = REST): boolean {
  const p = w.player;
  return p.power >= JETPACK && p.power <= BLINK && p.dash === 0 && !p.grounded && p.coyote <= STEP && !p.wall && !p.wallCoyote
    && !aboutToLand(p, colliders, input.down) && !w.pieces.some(rt => rt.def.takesJump?.(rt, p)) && !meansWall(p, colliders, input);
}

/**
 * Would this press become a wall jump with empty hands? A jump pressed a little before
 * touching the wall is remembered, and that has to feel the same with a power-up.
 * The normal movement answers it itself, so the two can never disagree.
 */
function meansWall(p: Readonly<PlayerState>, colliders: readonly Collider[], input: InputFrame): boolean {
  if (!colliders.some(c => c.kind === 'solid' && c.x < p.x + PLAYER_W + REACH && c.x + c.w > p.x - REACH && c.y < p.y + PLAYER_H + REACH && c.y + c.h > p.y - REACH)) return false;
  return foresee({ ...p, jumpHeld: false }, colliders, input) === 'walljump';
}

/** What the normal movement makes of a remembered jump before it is forgotten. Moves `q`. */
function foresee(q: PlayerState, colliders: readonly Collider[], input: InputFrame): 'jump' | 'walljump' | null {
  const held = { ...input, jump: true }, owners = colliders.map(() => 0);
  do {
    for (const { type } of stepPlayer(q, held, colliders, owners, { x: 0, y: 0 }, STEP).events) if (type === 'jump' || type === 'walljump') return type;
    if (q.dead || q.grounded || colliders.some(c => c.kind === 'hazard' && touches(playerRect(q), c))) return null;
  } while (q.buffer > 0);
  return null;
}

/**
 * For gadgets that answer to a jump in mid-air: is the ground or a wall about to answer
 * to it anyway? A gadget doesn't see the keys, so it takes the player to go on as they fly.
 */
export function answersItself(w: World): boolean {
  const p = w.player, dir = p.running || p.vx * p.facing > 0 ? p.facing : 0;
  const colliders = [...w.base, ...w.pieces.flatMap(rt => rt.def.colliders(rt))];
  return foresee({ ...p }, colliders, { ...REST, left: dir < 0, right: dir > 0, run: p.running }) !== null;
}

/** So close above safe ground that jump means the ground. */
function aboutToLand(p: Readonly<PlayerState>, colliders: readonly Collider[], down: boolean): boolean {
  if (p.vy <= 0) return false;
  const feet = p.y + PLAYER_H, far = 2 + p.vy * POWER.landing;
  const under = colliders.filter(c => c.x < p.x + PLAYER_W && c.x + c.w > p.x && c.y < feet + far && c.y + c.h > p.y);
  return under.some(c => (c.kind === 'solid' || (c.kind === 'oneway' && !down)) && c.y >= feet - 0.1) && !under.some(c => c.kind === 'hazard');
}

/** Where a blink would end. Null = nowhere to go, then it is not used up. Never inside something solid or deadly. */
export function blinkTarget(p: Readonly<PlayerState>, colliders: readonly Collider[], dir: number): number | null {
  for (let far: number = POWER.blink; far >= POWER.blinkLeast; far -= 2) {
    const x = p.x + dir * far, box = { x: x - 1, y: p.y, w: PLAYER_W + 2, h: PLAYER_H };
    if (x < 0 || x > WIDTH - PLAYER_W) continue;
    if (!colliders.some(c => c.kind !== 'oneway' && (c.kind === 'hazard' ? touches(box, c) : overlaps(box, c)))) return x;
  }
  return null;
}

/** Before the player moves. May change their speed and `force`. */
export function usePower(w: World, input: InputFrame, colliders: readonly Collider[], force: Vec): SimEvent[] {
  const p = w.player, events: SimEvent[] = [];
  const pressed = input.jump && !p.jumpHeld && canUse(w, colliders, input);
  const use = () => {
    events.push({ type: 'power', what: 'use', power: p.power, x: p.x, y: p.y });
    p.jumpHeld = true; // this press has been taken care of
    p.buffer = p.bumpTime = p.leap = p.leapTime = p.stale = p.cling = p.kick = 0;
    p.jumping = p.sliding = false;
  };
  const spend = (amount: number) => { p.powerLeft = p.powerLeft - amount > 1e-6 ? p.powerLeft - amount : 0; };

  switch (p.power) {
    case JETPACK:
    case GLIDER:
      if (pressed) { use(); p.powerOn = true; }
      if (!input.jump || p.grounded) p.powerOn = false;
      if (!p.powerOn) break;
      if (p.power === JETPACK) {
        const rise = p.y < POWER.ceiling ? 0 : POWER.rise; // hovers at the top, where one can still be seen
        // A jump that is still faster goes first, and so does a leap from wall to wall. Then the one
        // turns into the other without a jolt, and whoever lets go before that has burned nothing
        if (p.leap || p.vy + T.gravity * STEP < -rise) break;
        if (p.jumping) { // it takes over now: from here on letting go cuts nothing short
          p.jumping = false;
          events.push({ type: 'power', what: 'use', power: JETPACK, x: p.x, y: p.y });
        }
        force.y += towards(p, Math.max(-rise, p.vy - POWER.thrust * STEP), true);
      } else {
        if (p.vy <= POWER.glide / 2) break; // nothing to hold up yet
        force.y += towards(p, p.vy > POWER.glide ? Math.max(POWER.glide, p.vy - POWER.brake * STEP) : Math.min(POWER.glide, p.vy + T.gravity * STEP), true);
      }
      spend(STEP);
      break;
    case AIR_JUMP: {
      if (!pressed) break;
      use();
      const dir = keyOf(input), top = (input.run ? T.run : T.walk) + T.jumpPush;
      if (dir && p.vx * dir < top) p.vx += dir * Math.min(T.jumpPush, top - p.vx * dir);
      const vy = Math.min(p.vy, -T.jump);
      p.boost = p.vy - vy;
      p.vy = vy;
      p.jumping = true;
      spend(1);
      break;
    }
    case DASH:
      if (pressed) {
        use();
        p.facing = (keyOf(input) || p.facing) as 1 | -1;
        p.dash = p.facing * POWER.dashTime;
        spend(1);
      }
      break;
    case BLINK: {
      if (!pressed) break;
      const dir = (keyOf(input) || p.facing) as 1 | -1, x = blinkTarget(p, colliders, dir);
      if (x === null) break;
      use();
      p.x = x;
      p.vy = Math.min(p.vy, -40); // a moment to look around
      p.facing = dir;
      spend(1);
      break;
    }
    case SHIELD: break;
    case SLOW: spend(STEP / POWER.slow); break; // counted in the seconds a person feels
    default: spend(STEP);
  }

  if (p.dash) {
    const dir = Math.sign(p.dash), left = Math.abs(p.dash) - STEP, blocked = Math.abs(p.dash) < POWER.dashTime && Math.abs(p.vx) < 1;
    if (p.grounded || blocked || left < 1e-6) {
      p.dash = 0;
      if (!blocked) p.vx = dir * T.run;
    } else {
      p.dash = dir * left;
      p.vx = dir * POWER.dash;
      force.x = 0;
      force.y = towards(p, 0, input.jump);
    }
  }
  if (p.power && p.powerLeft <= 0 && !p.dash) lose(p, events);
  return events;
}

/**
 * After the player moved. Whoever jumps with a jetpack on their back and keeps holding goes on into
 * climbing. Only a jump that began with it: one that is under way when it is picked up stays the jump it was.
 */
export function ignite(p: PlayerState, events: readonly SimEvent[]): void {
  if (p.power === JETPACK && events.some(e => e.type === 'jump' || e.type === 'walljump')) p.powerOn = true;
}

/** A hazard touches the player. True if a power-up keeps them alive. */
export function takeHit(p: PlayerState, events: SimEvent[]): boolean {
  if (p.safe > 0) return true;
  if (p.power !== SHIELD) return false;
  events.push({ type: 'power', what: 'hit', power: SHIELD, x: p.x, y: p.y });
  p.safe = POWER.grace;
  p.powerLeft--;
  if (p.powerLeft <= 0) give(p, 0, 0);
  return true;
}

/** Pick up what the player touches. */
export function pickUps(w: World, events: SimEvent[]): void {
  const p = w.player;
  for (const rt of w.pieces) {
    if (!rt.def.pickUp) continue;
    const r = rt.def.reach(rt.piece);
    if (p.x < r.x + r.w && p.x + PLAYER_W > r.x && p.y < r.y + r.h && p.y + PLAYER_H > r.y && rt.def.pickUp(rt, p)) {
      events.push({ type: 'power', what: 'get', power: p.power, x: p.x, y: p.y });
    }
  }
}

/** Uses jump in mid-air: worth trying for the solver. */
export const wantsJump = (p: Readonly<PlayerState>): boolean => p.power >= JETPACK && p.power <= BLINK && !p.dash;
/** Helps to get further than one can jump. */
export const carries = (p: Readonly<PlayerState>): boolean => wantsJump(p) || p.dash !== 0;
