import { afterEach, describe, expect, it } from 'vitest';
import { TILE, WIDTH } from '../core/constants';
import { overlaps } from '../core/geometry';
import { capArt } from '../design/caps';
import { mapColliders } from '../maps';
import { lessonLevel, LESSONS } from '../maps/lessons';
import { inHand } from './controls';
import { READY } from './ready';
import { signOf } from './signs';

describe('the signs in the lessons', () => {
  afterEach(() => { inHand.pad = null; });

  it('show the keys, or the buttons that are in hand', () => {
    const caps = () => LESSONS.map(l => signOf(lessonLevel(l))!.caps);
    expect(caps()).toEqual([['WASD', 'Space'], ['Space'], ['Shift'], ['S'], ['Space']]);
    inHand.pad = 'Xbox Wireless Controller';
    expect(caps()).toEqual([['xbox stick', 'xbox bottom'], ['xbox bottom'], ['xbox left'], ['xbox stick down'], ['xbox bottom']]);
  });
  it('are on the screen, and not in a wall', () => {
    for (const lesson of LESSONS) for (const pad of [null, 'Xbox Wireless Controller']) {
      inHand.pad = pad;
      const { caps, x, y } = signOf(lessonLevel(lesson))!, h = Math.max(...caps.map(c => capArt(c).h)), w = caps.reduce((sum, c) => sum + capArt(c).w, 0);
      const box = { x, y: y - h, w, h };
      expect(box.x >= 0 && box.x + box.w <= WIDTH && box.y >= TILE, lesson.move).toBe(true);
      expect(mapColliders(lesson.map).some(c => overlaps(c, box)), `${lesson.move} ${pad}`).toBe(false);
    }
  });
  it('are nowhere else', () => { for (const level of READY.levels) expect(signOf(level)).toBeNull(); });
});
