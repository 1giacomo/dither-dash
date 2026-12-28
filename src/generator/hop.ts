import { PLAYER_H, PLAYER_W, STEP, TILE } from '../core/constants';
import { playerRect, touches } from '../core/geometry';
import type { Collider } from '../core/types';
import { stepPlayer } from '../motion/step-player';
import { jumpReach } from '../motion/tuning';
import { createPlayer } from '../sim/world';
import type { Span } from './probe';

/** How much of the longest possible jump a gap may use. */
export const stretch = (difficulty: number): number => 0.5 + 0.34 * difficulty;
/** Most tiles a jump may climb. 3 is close to the limit. */
export const climb = (difficulty: number): number => (difficulty < 0.3 ? 2 : 3);

/** px between two places, sideways. */
export const gapBetween = (a: Span, b: Span): number => Math.max(0, b.x0 - a.x1, a.x0 - b.x1);

/** Does the gap fit the jump on paper, with room to spare? */
export function comfortable(a: Span, b: Span, difficulty: number): boolean {
  const rise = a.y - b.y;
  if (rise > climb(difficulty) * TILE + 6) return false;
  const reach = jumpReach(rise, true);
  return reach !== null && gapBetween(a, b) <= reach * stretch(difficulty);
}

/**
 * Tries the jump with the real physics: run up, jump, steer. `slack` px are
 * kept free at the edges. Pieces are frozen at the moment of the spans.
 */
export function canHop(a: Span, b: Span, ground: readonly Collider[], slack: number): boolean {
  const left = Math.min(a.x0, b.x0) - 48, right = Math.max(a.x1, b.x1) + 48 + PLAYER_W;
  const top = Math.min(a.y, b.y) - 90, bottom = Math.max(a.y, b.y) + 40;
  const colliders = [...ground, ...a.held, ...b.held]
    .filter(c => c.x < right && c.x + c.w > left && c.y < bottom && c.y + c.h > top)
    .map((c, part) => ({ ...c, part }));
  const owners: number[] = new Array(colliders.length).fill(0);
  const room = Math.min(slack, (b.x1 - b.x0) / 3), zone0 = b.x0 + room, zone1 = b.x1 - room;
  const edge = Math.min(slack, (a.x1 - a.x0) / 3), a0 = a.x0 + edge, a1 = a.x1 - edge;
  const middle = (b.x0 + b.x1) / 2, side = middle >= (a.x0 + a.x1) / 2 ? 1 : -1;
  const clampA = (x: number) => Math.max(a0, Math.min(a1, x));
  // nearest point to the target first, then with more room, then from the far side
  const spots = [clampA(side > 0 ? Math.min(a1, middle) : Math.max(a0, middle)), side > 0 ? a1 : a0, clampA((side > 0 ? a1 : a0) - side * 20), side > 0 ? a0 : a1];
  for (const from of new Set(spots)) for (const late of [false, true]) {
    if (attempt(from, late)) return true;
  }
  return false;

  function attempt(from: number, late: boolean): boolean {
    const dir = middle > from ? 1 : -1;
    const p = createPlayer({ x: a.bounce ? from : clampA(from - dir * 40), y: a.y - PLAYER_H - (a.bounce ? 3 : 0) });
    p.grounded = !a.bounce;
    let jumped = false, held = 0;
    for (let t = 0; t < 170; t++) {
      if (!jumped && (a.bounce ? p.vy < 0 : dir > 0 ? p.x >= from : p.x <= from)) jumped = true;
      if (jumped) held++;
      const above = p.y + PLAYER_H <= b.y + 1;
      // late: go straight up first, then over the edge
      const ahead = p.x + p.vx * 0.06;
      const steer = !jumped ? (a.bounce ? 0 : dir) : late && !above ? 0 : ahead < zone0 ? 1 : ahead > zone1 ? -1 : 0;
      const { events } = stepPlayer(p, {
        left: steer < 0, right: steer > 0, up: false, down: false, run: true,
        jump: jumped && !a.bounce && held < 24,
      }, colliders, owners, { x: 0, y: 0 }, STEP);
      const box = playerRect(p);
      if (p.dead || colliders.some(c => c.kind === 'hazard' && touches(box, c))) return false;
      const there = p.x >= b.x0 - 1 && p.x <= b.x1 + 1;
      if (jumped && held > 2 && there) {
        if (p.grounded && Math.abs(p.y + PLAYER_H - b.y) < 1.5) return true;
        if (b.bounce && events.some(e => e.type === 'bounce' && Math.abs(e.y + PLAYER_H - b.y) < 2)) return true;
      }
      // too low to get there any more
      if (p.y > bottom || (jumped && p.vy > 0 && p.y + PLAYER_H > b.y + 5)) return false;
      if (jumped && p.grounded && held > 6 && !a.bounce) return false;
    }
    return false;
  }
}
