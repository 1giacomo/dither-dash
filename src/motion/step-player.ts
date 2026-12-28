import { PLAYER_H, PLAYER_W, WIDTH } from '../core/constants';
import { overlaps, playerRect } from '../core/geometry';
import type { Collider, Contact, SimEvent, StepPlayer } from '../core/types';
import { TUNING as T } from './tuning';

const towards = (v: number, target: number, by: number): number =>
  v < target ? Math.min(v + by, target) : Math.max(v - by, target);

/** First working version: walk, run, jump, one-way platforms, being carried. */
export const stepPlayer: StepPlayer = (p, input, colliders, owners, force, dt) => {
  const contacts: Contact[] = [], events: SimEvent[] = [];
  const touch = (i: number, side: Contact['side']) =>
    contacts.push({ piece: owners[i]!, part: colliders[i]!.part, side });

  // what we stood on at the end of the last tick
  const ground: Collider | undefined = p.grounded
    ? colliders.find((c, i) => owners[i] === p.groundPiece && c.part === p.groundPart && c.kind !== 'hazard')
    : undefined;
  const grip = ground?.grip ?? 1;

  // left and right
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir) p.facing = dir as 1 | -1;
  p.running = input.run && dir !== 0;
  const goal = dir * (input.run ? T.run : T.walk);
  const speedingUp = dir !== 0 && Math.sign(goal) === Math.sign(p.vx || goal) && Math.abs(goal) >= Math.abs(p.vx);
  const rate = p.grounded ? (speedingUp ? T.groundAccel : T.groundStop) * grip : speedingUp ? T.airAccel : T.airStop;
  p.vx = towards(p.vx, goal, rate * dt) + force.x * dt;

  // jumping, with a little forgiveness on both sides
  const pressed = input.jump && !p.jumpHeld;
  p.jumpHeld = input.jump;
  p.buffer = pressed ? T.buffer : Math.max(0, p.buffer - dt);
  p.coyote = p.grounded ? T.coyote : Math.max(0, p.coyote - dt);
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = -T.jump;
    p.buffer = p.coyote = 0;
    p.jumping = true;
    p.grounded = false;
    events.push({ type: 'jump', x: p.x, y: p.y });
  }
  if (p.jumping && !input.jump && p.vy < 0) { p.vy *= T.jumpCut; p.jumping = false; }
  if (p.vy >= 0) p.jumping = false;
  p.vy = Math.min(p.vy + (T.gravity * (p.vy > 0 ? T.fallGravity : 1) + force.y) * dt, T.maxFall);

  // sideways, including the ride on whatever we stand on
  const carryX = ground && p.grounded ? (ground.vx + (ground.belt ?? 0)) * dt : 0;
  const carryY = ground && p.grounded ? ground.vy * dt : 0;
  p.y += carryY;
  p.x += p.vx * dt + carryX;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]!;
    if (c.kind !== 'solid' || !overlaps(playerRect(p), c)) continue;
    const fromLeft = p.x + PLAYER_W / 2 < c.x + c.w / 2;
    // standing on it, not beside it
    if (p.y + PLAYER_H - c.y < 3) continue;
    p.x = fromLeft ? c.x - PLAYER_W : c.x + c.w;
    if (fromLeft ? p.vx > 0 : p.vx < 0) p.vx = 0;
    touch(i, fromLeft ? 'right' : 'left');
  }
  p.x = Math.max(0, Math.min(WIDTH - PLAYER_W, p.x));

  // up and down
  const wasGrounded = p.grounded, feetBefore = p.y + PLAYER_H;
  p.y += p.vy * dt;
  p.grounded = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i]!;
    if (c.kind === 'hazard' || !overlaps(playerRect(p), c)) continue;
    const landing = p.vy >= 0 && feetBefore <= c.y + Math.max(3, c.vy * dt + 3);
    if (c.kind === 'oneway' && (!landing || input.down)) continue;
    if (landing) {
      p.y = c.y - PLAYER_H;
      touch(i, 'bottom');
      if (c.bounce) {
        p.vy = -c.bounce;
        events.push({ type: 'bounce', x: p.x, y: p.y });
        continue;
      }
      if (!wasGrounded && !p.grounded) events.push({ type: 'land', x: p.x, y: p.y });
      p.vy = 0;
      p.grounded = true;
      p.groundPiece = owners[i]!;
      p.groundPart = c.part;
    } else if (p.vy < 0 && p.y + PLAYER_H / 2 > c.y + c.h / 2) {
      p.y = c.y + c.h;
      p.vy = 0;
      p.jumping = false;
      touch(i, 'top');
    }
  }
  return { contacts, events };
};
