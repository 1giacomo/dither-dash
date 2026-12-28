import type { InputFrame } from '../core/types';

/** Physical keys, so WASD sits in the same place on every keyboard layout. */
const KEYS: Record<string, keyof InputFrame> = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  Space: 'jump',
  ShiftLeft: 'run', ShiftRight: 'run',
};

/** A key pressed and let go between two reads still counts, unless it is older than this. */
const TAP_MS = 120;

export class Keyboard {
  /** Keys that are down, the last pressed at the end. */
  private held = new Set<string>();
  /** Keys pressed since the last read, and when. */
  private tapped = new Map<string, number>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', e => this.down(e));
    target.addEventListener('keyup', e => this.up(e));
    // Keys let go while another window, tab or frame is in front never send a keyup
    const release = () => this.release();
    target.addEventListener('blur', release);
    target.addEventListener('pagehide', release);
    target.document?.addEventListener('visibilitychange', release);
  }

  /** What is held right now. Of two opposite keys, the one pressed last wins. */
  read(): InputFrame {
    const f: InputFrame = { left: false, right: false, up: false, down: false, jump: false, run: false };
    const now = performance.now();
    for (const [code, at] of this.tapped) if (now - at < TAP_MS && !this.held.has(code)) this.press(f, code);
    this.tapped.clear();
    for (const code of this.held) this.press(f, code);
    return f;
  }

  /** Forget every key. */
  release(): void {
    this.held.clear();
    this.tapped.clear();
  }

  private press(f: InputFrame, code: string): void {
    const key = KEYS[code]!;
    f[key] = true;
    if (key === 'left') f.right = false;
    if (key === 'right') f.left = false;
    if (key === 'down') f.up = false;
    if (key === 'up') { f.down = false; f.jump = true; } // W and ↑ jump as well
  }

  private down(e: KeyboardEvent): void {
    // macOS sends no keyup for keys let go while ⌘ is down
    if (e.key === 'Meta') this.release();
    if (e.metaKey || e.ctrlKey || e.altKey) return; // a shortcut, not a move
    if (!(e.code in KEYS) || isTyping(e.target)) return;
    e.preventDefault();
    if (this.held.has(e.code)) return;
    // Still held when the window came back: fine for walking, but it is no new jump
    if (e.repeat && (KEYS[e.code] === 'jump' || KEYS[e.code] === 'up')) return;
    this.held.add(e.code);
    this.tapped.set(e.code, performance.now());
  }

  private up(e: KeyboardEvent): void {
    // Firefox presses a focused button when Space is let go
    if (this.held.has(e.code)) e.preventDefault();
    this.held.delete(e.code);
    // With both Shift keys down, Windows reports only one of them being let go
    if (e.key === 'Shift' && !e.shiftKey) { this.held.delete('ShiftLeft'); this.held.delete('ShiftRight'); }
  }
}

/** Is this a place to type text into? Sliders and checkboxes are not. */
function isTyping(target: EventTarget | null): boolean {
  const el = target as Partial<HTMLElement> | null;
  if (!el?.matches) return false;
  return !!el.isContentEditable
    || el.matches('textarea, select, input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit], [type=color])');
}
