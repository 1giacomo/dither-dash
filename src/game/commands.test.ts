import { describe, expect, it, vi } from 'vitest';
import type { Level } from '../core/types';
import { lessonLevels } from './ready';
import { Commands, type Situation } from './commands';

const level = (seed: number): Level => ({ mapId: 'first-light', seed, difficulty: 0.2, start: { col: 1, row: 1 }, goal: { col: 9, row: 1 }, pieces: [] });
const HOME = level(1), now = (more: Partial<Situation> = {}): Situation => ({ level: HOME, offers: false, flag: false, pad: 'Xbox', player: { x: 400, y: 200 }, ...more });

describe('what the d-pad does', () => {
  /** Seconds after which it is still there, when this follows on a quiet minute. */
  const after = (change: Partial<Situation>) => {
    const commands = new Commands();
    commands.look(now(), 0);
    commands.look(now(), 60);
    expect(commands.shows(60)).toBe(false);
    commands.look(now(change), 61);
    return [61, 64, 66].map(t => { commands.look(now(change), t); return commands.shows(t); });
  };
  it('is shown when something changes, and is gone again soon', () => {
    for (const change of [{ level: level(2) }, { offers: true }, { flag: true }, { pad: null }]) expect(after(change), Object.keys(change)[0]).toEqual([true, true, false]);
  });
  it('is not shown for nothing', () => {
    expect(after({})).toEqual([false, false, false]);
    expect(after({ player: { x: 10, y: 10 } })).toEqual([false, false, false]);
  });
  it('is there when the game begins, and once more after the menu or after building', () => {
    const commands = new Commands();
    commands.look(null, 0); expect(commands.shows(0)).toBe(false);
    commands.look(now(), 1); expect(commands.shows(1)).toBe(true);
    commands.look(null, 2); expect(commands.shows(2)).toBe(false);
    commands.look(now(), 30); expect(commands.shows(30)).toBe(true);
  });
  it('leaves the lessons alone: they have signs of their own', () => {
    const commands = new Commands();
    commands.look(now({ level: lessonLevels()[0]! }), 1);
    expect(commands.shows(1)).toBe(false);
  });
  it('but says when there is help for somebody who is stuck in a lesson', () => {
    const fill = vi.fn(), g = new Proxy({}, { get: (_, key) => (key === 'fillRect' ? fill : () => {}), set: () => true }) as CanvasRenderingContext2D;
    const drawn = (offers: boolean) => {
      const commands = new Commands();
      commands.look(now({ level: lessonLevels()[0]!, offers, pad: null }), 1);
      fill.mockClear();
      commands.draw(g, { time: 1, calm: true });
      return fill.mock.calls.length > 0;
    };
    expect([drawn(false), drawn(true)]).toEqual([false, true]);
  });
});
