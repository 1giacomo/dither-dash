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

/** A focused element that only the selector `kind` matches. */
const focused = (kind: string, isContentEditable = false) =>
  ({ target: { isContentEditable, matches: (selector: string) => selector.split(', ').includes(kind) } });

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
  it('never stands still while rolling from one direction to the other', () => {
    const seen: string[] = [];
    const read = () => seen.push(on());
    down('KeyD'); read(); read();
    down('KeyA'); read(); up('KeyD'); read(); read();       // overlapping
    down('KeyD'); up('KeyA'); read();                       // both between two reads
    up('KeyD'); down('KeyA'); read();                       // let go first, but within the same tick
    expect(seen).toEqual(['right', 'right', 'left', 'left', 'left', 'right', 'left']);
  });
  it('treats A and ← as two keys for the same direction', () => {
    down('KeyA'); down('ArrowLeft'); up('KeyA');
    expect(on()).toBe('left');
    down('KeyD'); expect(on()).toBe('right');
    down('KeyA'); up('KeyD'); up('KeyA'); expect(on()).toBe('left');
    up('ArrowLeft'); expect(on()).toBe('');
  });
  it('does the same for up and down', () => {
    down('KeyS'); down('KeyW'); expect(on()).toBe('up jump');
    up('KeyW'); expect(on()).toBe('down');
  });
  it('works in any order of run, direction and jump', () => {
    const codes = ['ShiftLeft', 'KeyD', 'Space'];
    for (const first of codes) for (const second of codes) for (const third of codes) {
      if (new Set([first, second, third]).size < 3) continue;
      for (const c of [first, second, third]) down(c);
      expect(on()).toBe('right jump run');
      for (const c of [first, second, third]) down(c, { repeat: true });
      expect(on()).toBe('right jump run');
      up(first); up(second);
      expect(on()).toBe({ ShiftLeft: 'run', KeyD: 'right', Space: 'jump' }[third]);
      up(third);
      expect(on()).toBe('');
    }
  });
  it('shows a short tap against a held direction for one read', () => {
    down('KeyD'); on();
    down('KeyA'); up('KeyA');
    expect(on()).toBe('left');
    expect(on()).toBe('right');
  });
  it('sees two jumps when jump is pressed again within one tick, or with another key', () => {
    down('Space'); expect(on()).toBe('jump');
    up('Space'); down('Space');
    expect([on(), on(), on()]).toEqual(['', 'jump', 'jump']);
    down('KeyW');
    expect([on(), on()]).toEqual(['up', 'up jump']);
    up('Space'); expect(on()).toBe('up jump');
    up('KeyW'); expect(on()).toBe('');
    down('Space'); on(); up('Space'); down('Space'); up('Space');
    expect([on(), on(), on()]).toEqual(['', 'jump', '']);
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
  it('does not turn a press during a death into a new jump after it', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    down('Space'); on();
    up('Space'); down('Space'); // nobody reads while the player is dead
    now.mockReturnValue(1650);
    expect([on(), on()], 'held all along, so the game waits for the next press').toEqual(['jump', 'jump']);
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
  it.each(['button', 'a[href]', 'input', 'select', 'textarea', '[role=slider]', '[role=checkbox]'])('leaves every key to a focused %s', kind => {
    for (const code of ['Space', 'ArrowLeft', 'ArrowDown', 'KeyW', 'KeyD', 'ShiftLeft']) {
      expect(down(code, focused(kind)).defaultPrevented, code).toBe(false);
      expect(on(), code).toBe('');
      expect(up(code, focused(kind)).defaultPrevented, `${code} let go`).toBe(false);
      expect(on(), code).toBe('');
    }
  });
  it('leaves keys to text that can be edited in place, and takes them on the canvas', () => {
    expect(down('KeyA', focused('div', true)).defaultPrevented).toBe(false);
    expect(on()).toBe('');
    expect(down('KeyA', focused('canvas')).defaultPrevented).toBe(true);
    expect(on()).toBe('left');
  });
  it('notices a key let go after the focus moved to a control', () => {
    down('KeyD'); on();
    down('KeyA', focused('input'));
    expect(on()).toBe('right');
    expect(up('KeyD', focused('button')).defaultPrevented, 'or Firefox would press the button').toBe(true);
    expect(on()).toBe('');
  });
});
