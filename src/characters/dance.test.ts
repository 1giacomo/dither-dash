import { describe, expect, it } from 'vitest';
import * as cast from './cast';
import { danceAt, STEP_NAMES } from './dance';
import { DUST, NIGHT } from './frame';

const everybody = Object.values(cast), LIVE = { calm: false }, CALM = { calm: true };
/** A whole dance, five pictures a beat. */
const moments = (c: (typeof everybody)[number]): number[] => Array.from({ length: c.dance.steps.length * 20 }, (_, i) => (i + 0.5) / 5 / c.dance.tempo);
const cellsOf = (at: ReturnType<typeof danceAt>): string => {
  const cells: string[] = [`${at.up},${at.facing}`];
  at.frame.each((x, y, v) => cells.push(`${x},${y},${v}`));
  return cells.join(' ');
};

describe('dances', () => {
  it('gives everybody a dance of their own', () => {
    expect(new Set(everybody.map(c => c.dance.steps.join())).size).toBe(everybody.length);
    for (const c of everybody) {
      expect(c.dance.steps.length, c.name).toBeGreaterThanOrEqual(3);
      expect(c.dance.tempo, c.name).toBeGreaterThan(0.8);
      expect(c.dance.tempo, c.name).toBeLessThanOrEqual(3);
    }
  });
  it('uses every step', () => {
    const used = new Set(everybody.flatMap(c => c.dance.steps));
    expect(STEP_NAMES.filter(s => !used.has(s))).toEqual([]);
  });
});

for (const c of everybody) describe(`${c.name} dances`, () => {
  it('moves, stays on the ground and never gets ahead of the collision box', () => {
    const looks = new Set<string>(), wrong: string[] = [];
    for (const time of moments(c)) {
      const at = danceAt(c, time, LIVE);
      let count = 0, bottom = -99, right = -99;
      at.frame.each((x, y, v) => {
        if (v === NIGHT) return;
        count++; right = Math.max(right, x);
        if (v !== DUST) bottom = Math.max(bottom, y);
      });
      const fine = count > 25 && right <= 12 && bottom >= 11 && bottom <= 13 + at.up && at.up >= 0 && at.up <= 6;
      if (!fine) wrong.push(`${time.toFixed(2)} s: ${count} cells, right ${right}, bottom ${bottom}, up ${at.up}`);
      looks.add(cellsOf(at));
    }
    expect(wrong).toEqual([]);
    expect(looks.size).toBeGreaterThan(16);
  });
  it('repeats exactly', () => {
    for (const time of [0, 0.4, 1.7, 3.3, 8.2]) expect(cellsOf(danceAt(c, time, LIVE))).toBe(cellsOf(danceAt(c, time, LIVE)));
  });
  it('only sways in calm mode: no jumps, no turns, no glitches', () => {
    for (let time = 0; time < 8; time += 0.4) {
      const at = danceAt(c, time, CALM, 1);
      expect([at.up, at.facing]).toEqual([0, 1]);
      expect(cellsOf(at)).toBe(cellsOf(danceAt(c, time, CALM, 0)));
    }
  });
});
