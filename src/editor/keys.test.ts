import { describe, expect, it } from 'vitest';
import { shortcut, type Focus, type Key } from './keys';

const key = (code: string, over: Partial<Key> = {}): Key => ({
  code, key: code.replace(/^Key/, '').toLowerCase().replace(/^\w/, c => (code.startsWith('Key') ? c : c.toUpperCase())),
  shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...over,
});
const at = (over: Partial<Focus> = {}): Focus => ({ field: false, slider: false, button: false, inPanel: false, focusShown: false, ...over });
const level = at(), field = at({ field: true, inPanel: true, focusShown: true }), slider = at({ slider: true, inPanel: true });

describe('keys in debug mode', () => {
  it('edit the selection', () => {
    expect(shortcut(key('ArrowLeft', { key: 'ArrowLeft' }), level)).toEqual({ x: -1, y: 0 });
    expect(['KeyQ', 'KeyE', 'KeyD'].map(k => shortcut(key(k), level))).toEqual(['left', 'right', 'duplicate']);
    expect(shortcut(key('Backspace'), level)).toBe('delete');
    expect(shortcut(key('KeyZ', { metaKey: true }), level)).toBe('undo');
    expect(shortcut(key('KeyZ', { ctrlKey: true, shiftKey: true, key: 'Z' }), level)).toBe('redo');
  });
  it('never fire while typing', () => {
    for (const code of ['KeyQ', 'KeyE', 'KeyD', 'Backspace', 'Delete', 'KeyN', 'KeyR']) expect(shortcut(key(code), field)).toBe('browser');
    expect(shortcut(key('ArrowLeft', { key: 'ArrowLeft' }), field)).toBe('browser');
    expect(shortcut(key('KeyZ', { metaKey: true }), field)).toBe('browser');
    expect(shortcut(key('Escape'), field)).toBe('level');
  });
  it('leave sliders and buttons their own keys', () => {
    expect(shortcut(key('ArrowLeft', { key: 'ArrowLeft' }), slider)).toBe('browser');
    expect(shortcut(key('KeyD'), slider)).toBe('duplicate');
    expect(shortcut(key('Space', { key: ' ' }), at({ button: true, inPanel: true }))).toBe('browser');
  });
  it('let Tab play, unless someone moves through the panel with it', () => {
    expect(shortcut(key('Tab'), level)).toBeNull();
    expect(shortcut(key('Tab', { shiftKey: true }), level)).toBe('panel');
    expect(shortcut(key('Tab'), at({ button: true, inPanel: true }))).toBe('play');
    expect(shortcut(key('Tab'), at({ button: true, inPanel: true, focusShown: true }))).toBe('browser');
  });
  it('leave browser shortcuts alone', () => {
    expect(shortcut(key('KeyD', { metaKey: true }), level)).toBeNull();
    expect(shortcut(key('KeyR'), level)).toBeNull();
  });
});
