/** What a key means in debug mode. Plain data in, so it can be tested. */
export interface Key { code: string; key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }
/** Where the focus is. */
export interface Focus { field: boolean; slider: boolean; button: boolean; inPanel: boolean; focusShown: boolean }

export type Use =
  | 'undo' | 'redo' | 'left' | 'right' | 'duplicate' | 'delete' | 'escape' | 'play'
  /** Move the focus. */
  | 'panel' | 'level'
  /** The browser handles it, but the game must not see it. */
  | 'browser'
  | { x: number; y: number };

const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
};
const SLIDER_KEYS = ['Home', 'End', 'PageUp', 'PageDown'];

/** Null: not ours, let everybody else have it. */
export function shortcut(e: Key, at: Focus): Use | null {
  if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (!at.inPanel) return e.shiftKey ? 'panel' : null; // the game itself switches with Tab
    // someone moving through the panel with the keyboard can go on; after a mouse click Tab plays
    return at.field || at.focusShown || e.shiftKey ? 'browser' : 'play';
  }
  if (e.key === 'Escape' && at.inPanel && (at.field || at.focusShown)) return 'level';
  if (at.field) return 'browser';

  const command = e.ctrlKey || e.metaKey;
  if (command && !e.altKey && e.key.toLowerCase() === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'y') return 'redo';
  if (command || e.altKey) return null;

  if (at.slider && (e.code in ARROWS || SLIDER_KEYS.includes(e.code))) return 'browser';
  if (at.button && (e.code === 'Space' || e.code === 'Enter')) return 'browser';
  if (e.code in ARROWS) return ARROWS[e.code]!;
  switch (e.key.toLowerCase()) {
    case 'q': return 'left';
    case 'e': return 'right';
    case 'd': return 'duplicate';
    case 'delete': case 'backspace': return 'delete';
    case 'escape': return 'escape';
    default: return null;
  }
}
