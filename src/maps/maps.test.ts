import { describe, expect, it } from 'vitest';
import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../core/constants';
import { goalRect, inGrid, overlaps, playerRect } from '../core/geometry';
import type { InputFrame, MapDef, Tile } from '../core/types';
import { TUNING } from '../motion/tuning';
import { createWorld, stepWorld } from '../sim/world';
import { baseAt, MAPS, mapById, mapColliders } from '.';

const solid = (map: MapDef, col: number, row: number) => '#='.includes(baseAt(map, col, row));
const name = (t: Tile) => `${t.col},${t.row}`;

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
function explore(map: MapDef, start: Tile, firstOnly = false): Set<string> {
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

/** Heights in tiles of every straight side of the ground that has free air next to it. */
function faces(map: MapDef): { col: number; top: number; tall: number; side: 1 | -1 }[] {
  const out: ReturnType<typeof faces> = [];
  for (const side of [-1, 1] as const) for (let col = 0; col < COLS; col++) {
    const open = (row: number) => row < ROWS && inGrid(col + side, row) && baseAt(map, col, row) === '#' && baseAt(map, col + side, row) === '.';
    for (let row = 0; row < ROWS; row++) {
      const top = row;
      while (open(row)) row++;
      if (row > top) out.push({ col, top, tall: row - top, side });
    }
  }
  return out;
}

/** Left ends of 3-tile platforms that are enough to finish each map: the way it is meant to be played. */
const HELP: Record<string, readonly [col: number, row: number][]> = {
  'first-light': [[12, 14], [19, 14], [26, 14]],
  'pyramids': [[9, 15], [14, 15]],
  'happy-trees': [[10, 14], [15, 13]],
  'metro': [[2, 15], [35, 9]],
  'grand-hotel': [[17, 17], [17, 13], [17, 9], [17, 5]],
  'cloud-nine': [[21, 13]],
  'low-tide': [[10, 9], [24, 8]],
  'neon-roofs': [[13, 15], [16, 12], [13, 9], [12, 6]],
  'sugar-rush': [[28, 11], [21, 11], [14, 11], [8, 11]],
  'do-not-wake': [[25, 12], [19, 11], [13, 10], [9, 8]],
  'night-shift': [[18, 15]],
  'first-snow': [[24, 13], [12, 15]],
  'not-responding': [[16, 15], [20, 13], [24, 10], [28, 7]],
  'glow-caps': [[10, 15], [25, 14]],
  'insert-coin': [[7, 14], [13, 15], [25, 15], [31, 14]],
  'lights-out': [[8, 12], [13, 11], [24, 10], [30, 9]],
  'last-fragments': [[7, 14], [13, 13], [19, 13], [26, 13]],
};
const withHelp = (map: MapDef): MapDef => ({
  ...map, id: `${map.id} with help`,
  base: map.base.map((line, row) => HELP[map.id]!.reduce((l, [col, r]) => r === row ? `${l.slice(0, col)}===${l.slice(col + 3)}` : l, line)),
});

describe('the maps', () => {
  it('are at least eight, with different ids, names and layouts', () => {
    expect(MAPS.length).toBeGreaterThanOrEqual(8);
    for (const key of ['id', 'name', 'backdrop'] as const) expect(new Set(MAPS.map(m => m[key])).size).toBe(MAPS.length);
    expect(new Set(MAPS.map(m => m.base.join())).size).toBe(MAPS.length);
  });
  it('begin with the gentlest one', () => expect(MAPS[0]).toBe(mapById('first-light')));
  it('have walls worth climbing on at least three, and a shaft to bounce up in', () => {
    expect(MAPS.filter(m => faces(m).some(f => f.tall >= 7)).length).toBeGreaterThanOrEqual(3);
    const shafts = MAPS.filter(m => faces(m).some(a => a.side === 1 && faces(m).some(b => {
      const wide = b.col - a.col - 1, shared = Math.min(a.top + a.tall, b.top + b.tall) - Math.max(a.top, b.top);
      return b.side === -1 && wide >= 2 && wide <= 4 && shared >= 4;
    })));
    expect(shafts.length).toBeGreaterThanOrEqual(1);
  });
  it('say so when a map does not exist', () => expect(() => mapById('nowhere')).toThrow('nowhere'));
});

for (const map of MAPS) describe(map.name, () => {
  const spots = [...map.starts, ...map.goals];

  it('offers 2 to 5 starts and goals', () => {
    for (const list of [map.starts, map.goals]) {
      expect(list.length).toBeGreaterThanOrEqual(2);
      expect(list.length).toBeLessThanOrEqual(5);
    }
  });
  it('keeps every start far from every goal', () => {
    for (const s of map.starts) for (const g of map.goals) {
      const far = Math.abs(s.col - g.col) >= 14 || Math.abs(s.row - g.row) >= 8;
      expect(far, `start ${name(s)} and goal ${name(g)}`).toBe(true);
    }
  });
  it('keeps the 2 tiles around each start and goal to itself', () => {
    spots.forEach((a, i) => spots.slice(i + 1).forEach(b =>
      expect(Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)), `${name(a)} and ${name(b)}`).toBeGreaterThan(2)));
  });
  it('gives every start and goal headroom and a second tile to stand on', () => {
    for (const t of spots) {
      for (const up of [0, 1, 2]) expect(baseAt(map, t.col, t.row - up), `above ${name(t)}`).toBe('.');
      expect([-1, 1].some(d => solid(map, t.col + d, t.row + 1) && baseAt(map, t.col + d, t.row) === '.'), name(t)).toBe(true);
    }
  });
  it('leaves more than half of the screen free', () => {
    const empty = map.base.join('').split('.').length - 1;
    expect(empty / (COLS * ROWS)).toBeGreaterThan(0.55);
  });
  it('cannot be beaten without the generator, not even by climbing', () => {
    for (const s of map.starts) expect([...explore(map, s)], `goals reached from ${name(s)}`).toEqual([]);
  });
  it('can be beaten with a few platforms in the right places', () => {
    const helped = withHelp(map);
    for (const s of map.starts) expect([...explore(helped, s, true)], `goals reached from ${name(s)}`).not.toEqual([]);
  });
});
