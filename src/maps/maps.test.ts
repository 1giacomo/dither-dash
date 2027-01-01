import { describe, expect, it } from 'vitest';
import { COLS, ROWS } from '../core/constants';
import { inGrid } from '../core/geometry';
import type { MapDef } from '../core/types';
import { allShapes, baseAt, MAPS, mapById, worldOf } from '.';
import { explore, name, solid } from './climber';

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
  'first-light': [[12, 18], [28, 18], [34, 18]],
  'pyramids': [[12, 19], [17, 19]],
  'happy-trees': [[11, 18], [17, 16]],
  'metro': [[3, 19], [6, 17], [38, 13], [38, 9]],
  'grand-hotel': [[8, 20], [8, 14], [20, 11], [25, 11], [37, 8]],
  'laundry-day': [[16, 21], [16, 17], [16, 13], [16, 9], [16, 5]],
  'cloud-nine': [[28, 16], [24, 14]],
  'low-tide': [[36, 20], [34, 15], [35, 13]],
  'neon-roofs': [[18, 19], [14, 17], [18, 14], [14, 11], [13, 8]],
  'sugar-rush': [[35, 17], [21, 14], [19, 11], [12, 9], [7, 7]],
  'do-not-wake': [[27, 17], [20, 17], [15, 15], [9, 13]],
  'night-shift': [[22, 20]],
  'first-snow': [[33, 17], [17, 18], [10, 17]],
  'not-responding': [[18, 20], [23, 18], [28, 17]],
  'glow-caps': [[11, 19], [26, 17], [33, 15]],
  'insert-coin': [[8, 18], [14, 19], [30, 19], [37, 18]],
  'lights-out': [[9, 16], [15, 15], [20, 14], [28, 14], [34, 15]],
  'last-fragments': [[8, 17], [14, 16], [20, 16], [26, 16], [33, 17]],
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
  it('come in other shapes when they are made of parts, all of them different', () => {
    const made = MAPS.filter(m => m.shapes);
    expect(made.length).toBeGreaterThanOrEqual(6);
    for (const map of made) {
      const all = allShapes(map);
      expect(new Set(all.map(m => m.base.join() + JSON.stringify(m.landmarks))).size).toBe(all.length);
      expect(all[2]).toBe(mapById(`${map.id}/2`));
      expect(all.map(m => worldOf(m.id))).toEqual(all.map(() => map.id));
      expect(all[2]!.theme).toBe(map.theme);
      expect(() => mapById(`${map.id}/${all.length}`)).toThrow();
    }
  });
  it('say so when a map does not exist', () => expect(() => mapById('nowhere')).toThrow('nowhere'));
});

for (const map of MAPS.flatMap(allShapes)) describe(map.id, () => {
  const spots = [...map.starts, ...map.goals], byHand = !!HELP[map.id];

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
  // the others are played in shapes-*.test.ts
  if (!byHand) return;
  it('cannot be beaten without the generator, not even by climbing', () => {
    for (const s of map.starts) expect([...explore(map, s)], `goals reached from ${name(s)}`).toEqual([]);
  });
  it('can be beaten with a few platforms in the right places', () => {
    const helped = withHelp(map);
    for (const s of map.starts) expect([...explore(helped, s, true)], `goals reached from ${name(s)}`).not.toEqual([]);
  });
});
