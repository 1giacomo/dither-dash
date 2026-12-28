import { describe, expect, it } from 'vitest';
import { COLS, PLAYER_H, PLAYER_W, ROWS, TILE } from '../core/constants';
import { goalRect, overlaps, playerRect } from '../core/geometry';
import type { InputFrame, MapDef, Tile } from '../core/types';
import { TUNING } from '../motion/tuning';
import { createWorld, stepWorld } from '../sim/world';
import { baseAt, MAPS, mapById } from '.';

const solid = (map: MapDef, col: number, row: number) => '#='.includes(baseAt(map, col, row));
const name = (t: Tile) => `${t.col},${t.row}`;

/** Every tile one can stand in without help, starting from `start`. Plays the real physics. */
function explore(map: MapDef, start: Tile): { reached: Set<string>; goals: Set<string> } {
  const world = createWorld({ mapId: map.id, seed: 0, difficulty: 0, start, goal: map.goals[0]!, pieces: [] });
  const fresh = { ...world.player }, reached = new Set([name(start)]), goals = new Set<string>(), queue = [start];
  const keys = (dir: number, jump: boolean): InputFrame =>
    ({ left: dir < 0, right: dir > 0, up: false, down: false, jump, run: true });
  const visit = (t: Tile) => {
    if (!reached.has(name(t))) { reached.add(name(t)); queue.push(t); }
  };
  for (let from = queue.shift(); from; from = queue.shift()) {
    // take off from the middle and from the very edge, at full speed
    for (const dir of [-1, 1]) for (const lean of [0, 12]) for (const jump of [true, false]) for (const turn of [999, 6, 14, 22, 30]) {
      const p = Object.assign(world.player, fresh, {
        x: from.col * TILE + (TILE - PLAYER_W) / 2 + dir * lean, y: (from.row + 1) * TILE - PLAYER_H, dead: false, finished: false,
      });
      for (let i = 0; i < 2; i++) stepWorld(world, keys(0, false));
      if (!p.grounded || p.dead) continue;
      p.vx = dir * TUNING.run;
      for (let tick = 0; tick < 150 && !p.dead; tick++) {
        p.finished = false; // walking through a goal must not end the search
        stepWorld(world, keys(tick < turn ? dir : -dir, jump));
        for (const goal of map.goals) if (overlaps(playerRect(p), goalRect(goal))) goals.add(name(goal));
        if (tick < 3 || !p.grounded) continue;
        const row = Math.round((p.y + PLAYER_H) / TILE) - 1;
        for (const x of [p.x + 1, p.x + PLAYER_W - 1]) {
          const col = Math.floor(x / TILE);
          if (solid(map, col, row + 1)) visit({ col, row });
        }
        break;
      }
    }
  }
  return { reached, goals };
}

describe('the maps', () => {
  it('are at least eight, with different ids, names and layouts', () => {
    expect(MAPS.length).toBeGreaterThanOrEqual(8);
    for (const key of ['id', 'name', 'backdrop'] as const) expect(new Set(MAPS.map(m => m[key])).size).toBe(MAPS.length);
    expect(new Set(MAPS.map(m => m.base.join())).size).toBe(MAPS.length);
  });
  it('begin with the gentlest one', () => expect(MAPS[0]).toBe(mapById('first-light')));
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
  it('cannot be beaten without the generator', () => {
    for (const s of map.starts) expect([...explore(map, s).goals], `goals reached from ${name(s)}`).toEqual([]);
  });
});
