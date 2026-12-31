import { afterEach, describe, expect, it } from 'vitest';
import { TILE, WIDTH } from '../core/constants';
import { overlaps } from '../core/geometry';
import { capArt } from '../design/caps';
import { mapColliders } from '../maps';
import { lessonLevel, LESSONS } from '../maps/lessons';
import { inHand } from './controls';
import { READY } from './ready';
import { signsOf } from './signs';

describe('the signs in the lessons', () => {
  afterEach(() => { inHand.pad = null; });

  const all = () => LESSONS.map(l => signsOf(lessonLevel(l), true));
  it('show the keys, or the buttons that are in hand', () => {
    const caps = () => all().map(signs => signs.flatMap(s => s.caps));
    expect(caps()).toEqual([['WASD', 'Shift'], ['Space'], ['Space'], ['S'], ['Space'], ['R']]);
    inHand.pad = 'Xbox Wireless Controller';
    expect(caps()).toEqual([['xbox stick', 'xbox r2'], ['xbox bottom'], ['xbox bottom'], ['xbox stick down'], ['xbox bottom'], ['xbox top']]);
  });
  it('are on the screen, and not in a wall', () => {
    for (const pad of [null, 'Xbox Wireless Controller']) {
      inHand.pad = pad;
      all().forEach((signs, i) => signs.forEach(({ caps, x, y }) => {
        const { move, map } = LESSONS[i]!, h = Math.max(...caps.map(c => capArt(c).h)), w = caps.reduce((sum, c) => sum + capArt(c).w, 0);
        const box = { x, y: y - h, w, h };
        expect(box.x >= 0 && box.x + box.w <= WIDTH && box.y >= TILE, move).toBe(true);
        expect(mapColliders(map).some(c => overlaps(c, box)), `${move} ${pad}`).toBe(false);
      }));
    }
  });
  it('give nothing away about the trap before somebody is in it', () => {
    expect(LESSONS.map(l => signsOf(lessonLevel(l)).length > 0)).toEqual(LESSONS.map(l => !l.trap));
  });
  it('are nowhere else', () => { for (const level of READY.levels) expect(signsOf(level, true)).toEqual([]); });
});
