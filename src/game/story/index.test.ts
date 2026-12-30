import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game } from '../game';
import { StoryMode } from '.';

vi.mock('./daily', async original => ({ ...await original<object>(), dayStage: () => new Promise(() => {}) }));

/** A canvas that remembers who listens to it, and a game with nothing but that. */
const page = () => {
  const heard = new Map<string, (e: object) => void>(), canvas = {
    style: { cursor: '' },
    addEventListener: (type: string, f: (e: object) => void) => { heard.set(type, f); },
    removeEventListener: (type: string) => { heard.delete(type); },
  };
  const game = {
    canvas, mode: 'play', time: 0, paused: false, god: false, speed: 1, character: { id: 'fib' }, restarts: 0,
    toLevel: (x: number, y: number) => ({ x, y }), setLevel() {}, restart() { this.restarts++; },
    on: () => () => {}, underlay: () => () => {}, overlay: () => () => {},
  };
  return { heard, canvas, game };
};
const key = (code: string, repeat = false) => ({ code, repeat }) as KeyboardEvent;

describe('the story as a mode', () => {
  let p: ReturnType<typeof page>, mode: StoryMode;
  beforeEach(() => {
    p = page();
    mode = new StoryMode({ game: p.game as unknown as Game, announce() {}, away: () => false });
    mode.enter();
  });
  const goal = () => (mode.story as unknown as { walker: { goal: number } }).walker.goal;

  it('walks on while an arrow is held, but nothing else repeats', () => {
    expect([mode.key(key('ArrowRight')), mode.key(key('KeyD', true)), goal()]).toEqual([true, true, 2]);
    expect(mode.key(key('Space', true)), 'still held from the menu').toBe(false);
    expect(mode.story.race).toBe(null);
  });
  it('stands still on the board, and leaves Escape there to the menu', () => {
    expect([mode.still, mode.key(key('Escape'))]).toEqual([true, false]);
    mode.key(key('Space'));
    expect(mode.still).toBe(false);
    expect([mode.key(key('Escape')), mode.still], 'in a level too').toEqual([false, false]);
    void mode.skip();
    expect(mode.still, 'another level is picked on the board').toBe(true);
  });
  it('takes no key away from the player during a level', () => {
    mode.key(key('Enter'));
    for (const code of ['ArrowLeft', 'KeyD', 'KeyW', 'Space', 'KeyS', 'ShiftLeft', 'KeyF', 'Digit1', 'Tab']) expect(mode.key(key(code)), code).toBe(false);
    for (const what of ['left', 'ok', 'back', 'r3'] as const) expect(mode.press(what), what).toBe(false);
    mode.restart();
    expect(p.game.restarts).toBe(1);
  });
  it('listens to the mouse only while it is on, and not in debug mode', () => {
    p.game.mode = 'edit';
    const spy = vi.spyOn(mode.story, 'click');
    p.heard.get('click')!({ button: 0, clientX: 1, clientY: 1 });
    expect(spy).not.toHaveBeenCalled();
    p.game.mode = 'play';
    p.heard.get('click')!({ button: 0, clientX: 1, clientY: 1 });
    expect(spy).toHaveBeenCalledOnce();
    mode.leave();
    expect([p.heard.size, p.canvas.style.cursor]).toEqual([0, '']);
  });
});
