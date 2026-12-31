/** A perfect climber, for the tests: finds out which goals need no help at all. */
import { PLAYER_H, PLAYER_W, TILE } from '../core/constants';
import { goalRect, overlaps, playerRect } from '../core/geometry';
import type { InputFrame, MapDef, Tile } from '../core/types';
import { TUNING } from '../motion/tuning';
import { createWorld, stepWorld } from '../sim/world';
import { baseAt, MAPS, mapColliders } from '.';

export const solid = (map: MapDef, col: number, row: number) => '#='.includes(baseAt(map, col, row));
export const name = (t: Tile) => `${t.col},${t.row}`;

/** A place on the side of the ground: the player's box touches it there. `side` is where the wall is. */
interface Hold { x: number; y: number; side: 1 | -1 }

/** The wall next to a box in the air, if there is one. The edges of the screen are no walls. */
function holdAt(map: MapDef, x: number, y: number): Hold | null {
  for (const side of [-1, 1] as const) {
    const col = Math.floor((side < 0 ? x - 1 : x + PLAYER_W) / TILE);
    for (const edge of [y + 2, y + PLAYER_H - 2]) {
      if (baseAt(map, col, Math.floor(edge / TILE)) === '#') return { x: side < 0 ? (col + 1) * TILE : col * TILE - PLAYER_W, y, side };
    }
  }
  return null;
}

/**
 * The goals one can get to without any piece, starting from `start`: all of
 * them, or with `firstOnly` just enough to know that there is one.
 *
 * Plays the real physics, plus a perfect climber on top: whoever touches the
 * side of the ground can go up and down it at will and jump off with full
 * strength, straight up or away from it, and turns on the spot in the air.
 * Real wall jumps are weaker, so a map that holds here also holds when somebody
 * tunes them.
 */
export function explore(map: MapDef, start: Tile, firstOnly = false): Set<string> {
  const world = createWorld({ mapId: MAPS[0]!.id, seed: 0, difficulty: 0, start, goal: map.goals[0]!, pieces: [] });
  world.base = mapColliders(map); // also for maps that are not in the list
  const fresh = { ...world.player }, seen = new Set<string>(), goals = new Set<string>();
  const queue: (Tile | Hold)[] = [];
  const stand = (t: Tile) => { if (!seen.has(name(t))) { seen.add(name(t)); queue.push(t); } };
  const hold = (h: Hold) => {
    const key = `${h.x}/${h.side}/${Math.round(h.y / 8)}`;
    if (seen.has(key)) return;
    seen.add(key);
    queue.push(h);
    for (const dy of [-8, 8]) { // climb on
      const y = Math.round(h.y / 8) * 8 + dy, next = holdAt(map, h.x, y);
      const free = [y + 1, y + PLAYER_H - 1].every(v => [h.x + 1, h.x + PLAYER_W - 1].every(u => '.='.includes(baseAt(map, Math.floor(u / TILE), Math.floor(v / TILE)))));
      if (next?.side === h.side && free) hold(next);
    }
  };
  const keys = (dir: number, jump: boolean): InputFrame =>
    ({ left: dir < 0, right: dir > 0, up: false, down: false, jump, run: true });
  /** Fly until something is touched. Turns round after `turn` ticks. */
  const fly = (dir: number, jump: boolean, turn: number) => {
    const p = world.player;
    for (let tick = 0; tick < 150 && !p.dead; tick++) {
      p.finished = false; // walking through a goal must not end the search
      if (tick === turn) p.vx = 0; // sharper than the real thing, so better air control changes nothing here
      stepWorld(world, keys(tick < turn ? dir : -dir, jump));
      for (const goal of map.goals) if (overlaps(playerRect(p), goalRect(goal))) goals.add(name(goal));
      if (p.dead) return;
      const wall = p.grounded ? null : holdAt(map, p.x, p.y);
      if (wall) hold(wall);
      if (tick < 3 || !p.grounded) continue;
      const row = Math.round((p.y + PLAYER_H) / TILE) - 1;
      for (const x of [p.x + 1, p.x + PLAYER_W - 1]) {
        const col = Math.floor(x / TILE);
        if (solid(map, col, row + 1)) stand({ col, row });
      }
      return;
    }
  };
  const turns = [999, 5, 12, 22];
  stand(start);
  for (let from = queue.shift(); from && !(firstOnly && goals.size); from = queue.shift()) {
    const p = world.player;
    if ('side' in from) {
      for (const jump of [true, false]) for (const push of jump ? [0, 0.4, 1] : [1]) for (const turn of [0, ...turns]) {
        Object.assign(p, fresh, { x: from.x, y: from.y, vx: -from.side * push * TUNING.run, vy: jump ? -TUNING.jump : 0, jumping: jump, jumpHeld: true });
        fly(-from.side, jump, turn);
      }
    } else {
      // take off from the middle and from the very edge, at full speed
      for (const dir of [-1, 1]) for (const lean of [0, 12]) for (const jump of [true, false]) for (const turn of turns) {
        Object.assign(p, fresh, { x: from.col * TILE + (TILE - PLAYER_W) / 2 + dir * lean, y: (from.row + 1) * TILE - PLAYER_H });
        for (let i = 0; i < 2; i++) stepWorld(world, keys(0, false));
        if (!p.grounded || p.dead) continue;
        p.vx = dir * TUNING.run;
        fly(dir, jump, turn);
      }
    }
  }
  return goals;
}
