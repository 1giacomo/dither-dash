import { describe, expect, it } from 'vitest';
import * as cast from './cast';
import { FRONT, FRONT_ABOVE } from './creature';
import { DUST, NIGHT } from './frame';
import { gestureAt, GESTURE_NAMES, gestureOf, headBack, lengthOf, type GestureName } from './gesture';
import { Frame, INK, MAIN } from './frame';

const everybody = Object.values(cast), view = (t: number, calm = false) => ({ time: 1.7 + t, calm });
const long = (name: GestureName): number => Math.min(3.5, lengthOf(name));
const cellsOf = (at: ReturnType<typeof gestureAt>): string => {
  const cells: string[] = [`${at?.up},${at?.facing}`];
  at?.frame.each((x, y, v) => cells.push(`${x},${y},${v}`));
  return cells.join(' ');
};

describe('gestures', () => {
  for (const name of GESTURE_NAMES) it(`${name}: everybody can do it, moves, stays on the ground and never gets ahead of the collision box`, () => {
    const wrong: string[] = [];
    for (const c of everybody) {
      const looks = new Set<string>();
      for (let i = 0; i < 12; i++) {
        const t = ((i + 0.5) / 12) * long(name), at = gestureAt(c, name, t, view(t))!;
        let count = 0, bottom = -99, ahead = 0;
        at.frame.each((x, y, v) => {
          if (v === NIGHT) return;
          count++;
          if (v !== DUST) bottom = Math.max(bottom, y);
          if (x > (y < 0 ? FRONT_ABOVE : FRONT)) ahead++;
        });
        if (count < 25 || ahead || bottom < 11 || bottom > 13 + at.up || at.up > 6) wrong.push(`${c.name} ${t.toFixed(2)} s: ${count} cells, ${ahead} ahead, bottom ${bottom}`);
        looks.add(cellsOf(at));
      }
      if (looks.size < 3) wrong.push(`${c.name} hardly moves`);
    }
    expect(wrong).toEqual([]);
  });
  it('end by themselves, except for sitting', () => {
    for (const name of GESTURE_NAMES) {
      const c = everybody[0]!;
      expect(gestureAt(c, name, -0.01, view(0))).toBeNull();
      expect(gestureAt(c, name, 60, view(60)) === null, name).toBe(name !== 'sit');
    }
  });
  it('are one still picture for whoever wants less motion', () => {
    for (const name of GESTURE_NAMES) for (const c of everybody.slice(0, 8)) {
      expect(new Set([0.1, 0.5, 1, 1.5].map(t => cellsOf(gestureAt(c, name, t, view(t, true), 1)))).size, `${c.name} ${name}`).toBe(1);
    }
  });
  it('come in turn: another one each time, and all of them', () => {
    for (const c of everybody) {
      const round = GESTURE_NAMES.map((_, n) => gestureOf(c, n + 1));
      expect(new Set(round).size, c.name).toBe(GESTURE_NAMES.length);
    }
    expect(new Set(everybody.map(c => gestureOf(c, 1))).size).toBeGreaterThan(5);
  });
  it('a head turns round where it is, tail or not', () => {
    const f = new Frame();
    for (let x = -1; x <= 9; x++) for (let y = -4; y < 10; y++) f.set(x, y, MAIN);
    f.set(-8, 2, MAIN); // the tip of a tail
    f.set(9, -1, INK); // the nose
    const back = headBack(f);
    expect([back.get(-1, -1), back.get(9, -1), back.get(9, 8), back.get(10, 0)]).toEqual([INK, MAIN, MAIN, 0]);
  });
});
