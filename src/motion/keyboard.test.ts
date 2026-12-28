import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Keyboard } from './keyboard';

/** The parts of a window that Keyboard uses. Node has events, but no keyboard. */
class FakeWindow extends EventTarget { document = new EventTarget(); }

let win: FakeWindow, keyboard: Keyboard;
beforeEach(() => { win = new FakeWindow(); keyboard = new Keyboard(win as unknown as Window); });

const send = (type: 'keydown' | 'keyup', code: string, more: Record<string, unknown> = {}): Event => {
  const e = new Event(type, { cancelable: true });
  const props = { code, key: code.replace(/(Left|Right)$/, ''), shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, repeat: false, ...more };
  for (const [k, value] of Object.entries(props)) Object.defineProperty(e, k, { value });
  win.dispatchEvent(e);
  return e;
};
const down = (code: string, more = {}) => send('keydown', code, more);
const up = (code: string, more = {}) => send('keyup', code, more);
/** What is on, as words. */
const on = () => Object.entries(keyboard.read()).filter(([, v]) => v).map(([k]) => k).join(' ');

/** An element that looks like `kind` to matches(). */
const field = (kind: string, isContentEditable = false) =>
  ({ target: { isContentEditable, matches: (selector: string) => selector.split(', ')[0] === kind } });

describe('the keyboard', () => {
  it.each([
    ['KeyA', 'left'], ['ArrowLeft', 'left'], ['KeyD', 'right'], ['ArrowRight', 'right'],
    ['KeyW', 'up jump'], ['ArrowUp', 'up jump'], ['KeyS', 'down'], ['ArrowDown', 'down'],
    ['Space', 'jump'], ['ShiftLeft', 'run'], ['ShiftRight', 'run'],
  ])('%s means %s', (code, meaning) => {
    expect(down(code).defaultPrevented).toBe(true);
    expect(on()).toBe(meaning);
    up(code);
    expect(on()).toBe('');
  });
  it('leaves other keys alone', () => {
    expect(down('KeyR').defaultPrevented).toBe(false);
    expect(on()).toBe('');
  });
  it('lets the last pressed of two opposite keys win, and goes back when it is let go', () => {
    down('KeyA'); expect(on()).toBe('left');
    down('ArrowRight'); expect(on()).toBe('right');
    up('ArrowRight'); expect(on()).toBe('left');
    down('KeyD'); down('KeyA', { repeat: true }); expect(on(), 'key repeat is not a new press').toBe('right');
    up('KeyA'); expect(on()).toBe('right');
  });
  it('keeps jumping while W is held, whatever else is pressed', () => {
    down('KeyW'); down('KeyS');
    expect(on()).toBe('down jump');
  });
  it('does not miss a tap between two reads', () => {
    down('Space'); up('Space');
    expect(on()).toBe('jump');
    expect(on()).toBe('');
  });
  it('forgets taps from long ago, for example from a menu', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    down('Space'); up('Space');
    now.mockReturnValue(1500);
    expect(on()).toBe('');
    now.mockRestore();
  });
  it('lets go of everything when the focus is lost', () => {
    for (const lose of [() => win.dispatchEvent(new Event('blur')), () => win.dispatchEvent(new Event('pagehide')), () => win.document.dispatchEvent(new Event('visibilitychange'))]) {
      down('KeyD'); down('Space');
      lose();
      expect(on()).toBe('');
    }
    down('KeyD', { repeat: true }); down('Space', { repeat: true });
    expect(on(), 'still held when the window is back: walk on, but no new jump').toBe('right');
  });
  it('does not get stuck when ⌘ hides a keyup', () => {
    down('KeyD');
    down('MetaLeft', { key: 'Meta', metaKey: true });
    expect(on()).toBe('');
  });
  it('leaves shortcuts to the browser', () => {
    for (const mod of ['metaKey', 'ctrlKey', 'altKey']) expect(down('KeyS', { [mod]: true }).defaultPrevented).toBe(false);
    expect(on()).toBe('');
  });
  it('notices that both Shift keys are up when only one is reported', () => {
    down('ShiftLeft', { shiftKey: true }); down('ShiftRight', { shiftKey: true });
    expect(on()).toBe('run');
    up('ShiftRight', { shiftKey: false });
    expect(on()).toBe('');
  });
  it('ignores typing in text fields, but still notices keys let go there', () => {
    down('KeyD');
    const e = new Event('keydown', { cancelable: true });
    for (const [k, value] of Object.entries({ code: 'KeyA', key: 'a', ...field('textarea') })) Object.defineProperty(e, k, { value });
    win.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(false);
    expect(on()).toBe('right');
    up('KeyD');
    expect(on()).toBe('');
  });
});
